import type { Database, Transaction } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { count, Doubt, tooMany } from "../doubt.ts";
import { describeError } from "../http.ts";
import { SOURCES } from "../sources.ts";
import type { Page, WikipediaClient } from "./client.ts";
import { readReviews, type Review, TEMPLATE } from "./reviews.ts";

const DAY = 24 * 60 * 60 * 1000;
/** As many as Wikipedia lists in one answer. */
const LISTED_AT_ONCE = 500;
/** As many texts as it sends in one answer. */
const READ_AT_ONCE = 50;
/** When more than this share of the articles in a run can't be read, it is us and not them. */
const MOST_UNREADABLE = 0.01;

export interface WikipediaImportOptions {
  sql: Database;
  client: WikipediaClient;
  /** Articles read in this run at most. */
  limit?: number;
  /** Reads every article again, for when we take more from them than before. */
  restart?: boolean;
  /** A person has looked at the numbers and says that they are right, so nothing is doubted. */
  trust?: boolean;
  /** Stops after the batch being stored. The next run goes on from there. */
  signal?: AbortSignal;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface WikipediaImportResult {
  listed: number | null;
  read: number;
  /** Those of them that broke our reader. They keep the reviews that they had, and the next list asks for them again. */
  unreadable: number;
  ended: "nothing left" | "limit reached" | "stopped";
}

/**
 * Lists the version of every article with a table of reviews, and reads the
 * ones that changed since they were last read. Every batch is stored before the
 * next is asked for, so a run can be stopped or killed at any moment.
 */
export function importWikipedia(options: WikipediaImportOptions): Promise<WikipediaImportResult> {
  return withLock(options.sql, LOCK.wikipedia, "Another Wikipedia import is running on this database.", () => work(options));
}

async function work(options: WikipediaImportOptions): Promise<WikipediaImportResult> {
  const { sql, client, signal, limit = Infinity, now = () => new Date(), log = () => {} } = options;
  const startedAt = now();
  let listed: number | null = null;
  let read = 0;
  let unreadable = 0;
  const done = (ended: WikipediaImportResult["ended"]): WikipediaImportResult => {
    if (!options.trust && tooMany(unreadable, read, MOST_UNREADABLE)) {
      throw new Doubt(`${count(unreadable)} of ${count(read)} articles can't be read. They keep the reviews that they had, and all others are stored.`);
    }
    return { listed, read, unreadable, ended };
  };

  if (options.restart) await sql`update wikipedia_articles set read_revision = null`;
  if (await hasUnfinishedList(sql, startedAt)) {
    log("Going on with the last list.");
  } else {
    const articles = await client.pages(
      {
        generator: "embeddedin", geititle: TEMPLATE, geinamespace: "0", geilimit: String(LISTED_AT_ONCE),
        prop: "info|pageprops", ppprop: "wikibase_item",
      },
      signal,
    );
    if (!articles) return done("stopped");
    listed = articles.length;
    await sql.begin((tx) => storeList(tx, articles, startedAt, options.trust ?? false));
    log(`${listed} articles listed.`);
  }

  const [due] = await sql<[{ articles: number }]>`
    select count(*)::int as articles from wikipedia_articles where removed_at is null and read_revision is distinct from listed_revision`;
  log(`${due.articles} articles are new or changed.`);
  let lastLog = now().getTime();
  for (;;) {
    if (signal?.aborted) return done("stopped");
    if (read >= limit) return done("limit reached");
    // Each article once in a run: a server that lags behind would answer with the old version again.
    const queue = await sql<{ id: number }[]>`
      select page_id as id from wikipedia_articles
      where removed_at is null and read_revision is distinct from listed_revision and (read_at is null or read_at < ${startedAt})
      order by page_id limit ${Math.min(READ_AT_ONCE, limit - read)}`;
    if (queue.length === 0) return done("nothing left");
    const asked = queue.map(({ id }) => id);
    const pages = await client.pages({ pageids: asked.join("|"), prop: "revisions", rvprop: "ids|content", rvslots: "main" }, signal);
    if (!pages) return done("stopped");
    const articles = readArticles(pages, (title, error) => {
      unreadable += 1;
      log(`"${title}" can't be read and keeps the reviews that it had: ${describeError(error)}`);
    });
    await sql.begin((tx) => storeArticles(tx, asked, pages, articles, now()));
    read += asked.length;
    if (now().getTime() - lastLog >= 60_000) {
      lastLog = now().getTime();
      log(`${read} of ${due.articles} articles read`);
    }
  }
}

/**
 * A list with articles nobody has asked for yet is used for a day. An article
 * that came in an older version than listed, from a server that lags behind,
 * waits for the next list.
 */
async function hasUnfinishedList(sql: Database, at: Date): Promise<boolean> {
  const [row] = await sql<{ unfinished: boolean }[]>`
    select exists (
      select from wikipedia_articles a
      where a.removed_at is null and a.read_revision is distinct from a.listed_revision
        and (a.read_at is null or a.read_at < l.listed_at)) as unfinished
    from (select max(listed_at) as listed_at from wikipedia_lists) l
    where l.listed_at > ${new Date(at.getTime() - DAY)}`;
  return row?.unfinished ?? false;
}

async function storeList(tx: Transaction, articles: Page[], at: Date, trust: boolean): Promise<void> {
  const rows = articles.map(({ pageid, title, lastrevid, pageprops }) => {
    if (!title || !Number.isSafeInteger(lastrevid)) throw new Error("Wikipedia sent a list that doesn't look as documented.");
    return { page_id: pageid, title, revision: lastrevid, item: pageprops?.wikibase_item ?? null };
  });
  await tx`create temp table listed on commit drop as
    select * from jsonb_to_recordset(${tx.json(rows as never)}) as r(page_id int, title text, revision bigint, item text)`;
  await tx`
    insert into wikipedia_articles (page_id, title, item, listed_revision) select page_id, title, item, revision from listed
    on conflict (page_id) do update set
      title = excluded.title, item = excluded.item, listed_revision = excluded.listed_revision, removed_at = null
    where (wikipedia_articles.title, wikipedia_articles.item, wikipedia_articles.listed_revision, wikipedia_articles.removed_at)
      is distinct from (excluded.title, excluded.item, excluded.listed_revision, null)`;
  await tx`insert into wikipedia_lists (listed_at, articles) values (${at}, ${rows.length})`;

  const [{ missing, present }] = await tx<[{ missing: number; present: number }]>`
    select count(*) filter (where l.page_id is null)::int as missing, count(*)::int as present
    from wikipedia_articles a left join listed l using (page_id) where a.removed_at is null`;
  if (!trust && tooMany(missing, present, SOURCES.wikipedia.mostMissing)) {
    throw new Doubt(`${count(missing)} of ${count(present)} known articles are missing in Wikipedia's list. That is too many to believe, so all are kept.`);
  }
  const gone = await tx<{ id: number }[]>`
    select page_id as id from wikipedia_articles a
    where removed_at is null and not exists (select from listed l where l.page_id = a.page_id)`;
  await remove(tx, gone.map(({ id }) => id), at);
}

/** Without its reviews. When the article is listed again, it is read again. */
async function remove(tx: Transaction, articles: number[], at: Date): Promise<void> {
  if (articles.length === 0) return;
  await tx`update wikipedia_articles set removed_at = ${at}, read_revision = null where page_id = any(${articles}::int[])`;
  await tx`delete from wikipedia_reviews where page_id = any(${articles}::int[])`;
}

interface Article {
  page_id: number;
  revision: number;
  reviews: Review[];
}

/** What the tables say. The text of an article goes no further than this. Anybody can write one, so one that breaks our reader must not keep us from the others. */
function readArticles(pages: Page[], skip: (title: string, error: unknown) => void): Article[] {
  return pages.flatMap(({ pageid, title, revisions }) => {
    const [latest] = revisions ?? [];
    const text = latest?.slots?.main?.content;
    if (!latest || text === undefined) return [];
    try {
      return [{ page_id: pageid, revision: latest.revid, reviews: readReviews(text) }];
    } catch (error) {
      skip(title ?? String(pageid), error);
      return [];
    }
  });
}

/** Stores what was read, replacing what was there. */
async function storeArticles(tx: Transaction, asked: number[], pages: Page[], articles: Article[], at: Date): Promise<void> {
  await remove(tx, pages.filter((page) => page.missing).map((page) => page.pageid), at);
  await tx`update wikipedia_articles set read_at = ${at} where page_id = any(${asked}::int[])`;
  await tx`
    update wikipedia_articles a set read_revision = r.revision, listed_revision = greatest(a.listed_revision, r.revision)
    from jsonb_to_recordset(${tx.json(articles.map(({ page_id, revision }) => ({ page_id, revision })))}) as r(page_id int, revision bigint)
    where r.page_id = a.page_id`;
  await tx`delete from wikipedia_reviews where page_id = any(${articles.map(({ page_id }) => page_id)}::int[])`;
  const reviews = articles.flatMap(({ page_id, reviews: said }) => said.map((review, position) => ({ page_id, position, ...review })));
  await tx`
    insert into wikipedia_reviews (page_id, position, reviewer, score, url)
    select * from jsonb_to_recordset(${tx.json(reviews as never)})
      as r(page_id int, position smallint, reviewer text, score text, url text)`;
}
