import type { Database, Transaction } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { count as inWords, Doubt, tooMany } from "../doubt.ts";
import { AWARDS_QUERY, readItemAwards, storeItemAwards } from "./awards.ts";
import { WikidataOverloadError, type WikidataClient } from "./client.ts";
import { detailsQuery, GAME_CLASSES_QUERY, idOf, listQueries, readItems, type WikidataItem } from "./items.ts";
import { readItemReviews, REVIEWS_QUERY, storeItemReviews } from "./reviews.ts";

const DAY = 24 * 60 * 60 * 1000;
/** Items read with one question. Twice as many take Wikidata more than twice as long. */
const BATCH = 500;
const SMALLEST_BATCH = 20;
/** A list that lacks more of the known items than this is more likely broken than right. */
const MAX_REMOVED_SHARE = 0.02;
/** Items of one batch that lost their names. IGDB's numbers are lost less often still. */
const [ENOUGH, MOST_LOST] = [20, 0.5];

export interface WikidataImportOptions {
  sql: Database;
  client: WikidataClient;
  /** Items read in this run at most. */
  limit?: number;
  /** Reads every item again, for when we ask about more than before. */
  restart?: boolean;
  /** A person has looked at the numbers and says that they are right, so nothing is doubted. */
  trust?: boolean;
  /** Stops after the batch being stored. The next run goes on from there. */
  signal?: AbortSignal;
  now?: () => Date;
  log?: (message: string) => void;
}

export interface WikidataImportResult {
  listed: number | null;
  read: number;
  ended: "nothing left" | "limit reached" | "stopped";
}

/**
 * Lists the version of every video game on Wikidata and reads the ones that
 * changed since they were last read. Every batch is stored before the next is
 * asked for, so a run can be stopped or killed at any moment.
 */
export function importWikidata(options: WikidataImportOptions): Promise<WikidataImportResult> {
  return withLock(options.sql, LOCK.wikidata, "Another Wikidata import is running on this database.", () => work(options));
}

async function work(options: WikidataImportOptions): Promise<WikidataImportResult> {
  const { sql, client, signal } = options;
  const now = options.now ?? (() => new Date());
  const log = options.log ?? (() => {});
  const limit = options.limit ?? Infinity;
  const startedAt = now();
  let listed: number | null = null;
  let read = 0;
  const done = (ended: WikidataImportResult["ended"]): WikidataImportResult => ({ listed, read, ended });

  const classRows = await client.ask(GAME_CLASSES_QUERY, signal);
  if (!classRows) return done("stopped");
  const classes = classRows.flatMap((row) => idOf(row.class?.value) ?? []);
  if (classes.length === 0) throw new Error("Wikidata sent no kinds of video games.");

  if (options.restart) await sql`update wikidata_items set read_version = null`;
  if (await hasUnfinishedList(sql, startedAt)) {
    log("Going on with the last list.");
  } else {
    const versions = await askForVersions(client, classes, signal);
    const reviews = versions && (await client.ask(REVIEWS_QUERY, signal));
    const awards = reviews && (await client.ask(AWARDS_QUERY, signal));
    if (!awards) return done("stopped");
    listed = versions.size;
    // Together, so that a list never counts when its reviews or awards are doubted.
    const stored = await sql.begin(async (tx) => {
      await storeList(tx, versions, startedAt, options.trust ?? false);
      return {
        reviews: await storeItemReviews(tx, readItemReviews(reviews), options.trust ?? false),
        awards: await storeItemAwards(tx, readItemAwards(awards), options.trust ?? false),
      };
    });
    log(`${listed} items, ${stored.reviews} reviews by magazines and ${stored.awards} awards listed.`);
  }

  const [due] = await sql<{ items: number }[]>`
    select count(*)::int as items from wikidata_items where removed_at is null and read_version is distinct from listed_version`;
  log(`${due!.items} items are new or changed.`);
  let batch = BATCH;
  let lastLog = now().getTime();
  for (;;) {
    if (signal?.aborted) return done("stopped");
    if (read >= limit) return done("limit reached");
    // Each item once in a run: a server that lags behind would answer with the old version again.
    const queue = await sql<{ item: string }[]>`
      select item from wikidata_items
      where removed_at is null and read_version is distinct from listed_version and (read_at is null or read_at < ${startedAt})
      order by item limit ${Math.min(batch, limit - read)}`;
    if (queue.length === 0) return done("nothing left");
    const asked = queue.map((row) => row.item);
    let rows;
    try {
      rows = await client.ask(detailsQuery(asked), signal);
    } catch (error) {
      if (!(error instanceof WikidataOverloadError) || asked.length <= SMALLEST_BATCH) throw error;
      batch = Math.ceil(asked.length / 2);
      log(`That is too much at once, asking for ${batch} items at a time.`);
      continue;
    }
    if (!rows) return done("stopped");
    const items = readItems(rows, new Set(classes));
    await sql.begin((tx) => storeItems(tx, asked, items, now(), options.trust ?? false));
    read += asked.length;
    if (now().getTime() - lastLog >= 10_000) {
      lastLog = now().getTime();
      log(`${read} of ${due!.items} items read`);
    }
  }
}

/** The version of every video game that Wikidata has. Null when the import was stopped. */
async function askForVersions(client: WikidataClient, classes: string[], signal?: AbortSignal): Promise<Map<string, number> | null> {
  const versions = new Map<string, number>();
  for (const query of listQueries(classes)) {
    const rows = await client.ask(query, signal);
    if (!rows) return null;
    for (const row of rows) {
      const item = idOf(row.item?.value);
      const version = Number(row.version?.value);
      if (!item || !Number.isSafeInteger(version)) throw new Error("Wikidata sent a list that doesn't look as documented.");
      versions.set(item, version);
    }
  }
  return versions;
}

/**
 * A list with items nobody has asked for yet is used for a day. An item that
 * came in an older version than listed, from a server that lags behind, waits
 * for the next list.
 */
async function hasUnfinishedList(sql: Database, at: Date): Promise<boolean> {
  const [row] = await sql<{ unfinished: boolean }[]>`
    select exists (
      select from wikidata_items i
      where i.removed_at is null and i.read_version is distinct from i.listed_version
        and (i.read_at is null or i.read_at < l.listed_at)) as unfinished
    from (select max(listed_at) as listed_at from wikidata_lists) l
    where l.listed_at > ${new Date(at.getTime() - DAY)}`;
  return row?.unfinished ?? false;
}

async function storeList(tx: Transaction, versions: Map<string, number>, at: Date, trust: boolean): Promise<void> {
  await tx`create temp table listed (item text primary key, version bigint not null) on commit drop`;
  const rows = [...versions].map(([item, version]) => ({ item, version }));
  for (let start = 0; start < rows.length; start += 20_000) {
    await tx`
      insert into listed
      select * from jsonb_to_recordset(${tx.json(rows.slice(start, start + 20_000))}) as r(item text, version bigint)`;
  }
  await tx`analyze listed`;
  await tx`
    insert into wikidata_items (item, listed_version) select item, version from listed
    on conflict (item) do update set listed_version = excluded.listed_version, removed_at = null
    where wikidata_items.listed_version <> excluded.listed_version or wikidata_items.removed_at is not null`;
  await tx`insert into wikidata_lists (listed_at, items) values (${at}, ${rows.length})`;

  const [count] = await tx<{ missing: number; present: number }[]>`
    select count(*) filter (where l.item is null)::int as missing, count(*)::int as present
    from wikidata_items i left join listed l using (item) where i.removed_at is null`;
  const { missing, present } = count!;
  if (!trust && tooMany(missing, present, MAX_REMOVED_SHARE)) {
    throw new Doubt(`${inWords(missing)} of ${inWords(present)} known items are missing in Wikidata's list. That is too many to believe, so all are kept.`);
  }
  await tx`
    update wikidata_items i set removed_at = ${at}
    where removed_at is null and not exists (select from listed l where l.item = i.item)`;
}

/** Stores what was read, replacing what was there. An item that was asked for but not sent is gone. */
async function storeItems(tx: Transaction, asked: string[], items: WikidataItem[], at: Date, trust: boolean): Promise<void> {
  const sent = items.map((item) => item.item);
  const named = await tx<{ item: string }[]>`select distinct item from wikidata_names where item = any(${asked}::text[])`;
  const stillNamed = new Set(items.filter((item) => item.names.length > 0).map((item) => item.item));
  const lost = named.filter((row) => !stillNamed.has(row.item)).length;
  if (!trust && lost >= ENOUGH && lost > named.length * MOST_LOST) {
    throw new Doubt(`Wikidata sent ${lost} of ${named.length} items without the names they had. They stay as they were.`);
  }
  await tx`
    update wikidata_items set removed_at = ${at}
    where item = any(${asked}::text[]) and item <> all(${sent}::text[])`;
  await tx`delete from wikidata_names where item = any(${asked}::text[])`;
  await tx`delete from wikidata_links where item = any(${asked}::text[])`;
  await tx`
    update wikidata_items i set
      kind = r.kind, label = r.label, release_year = r.release_year,
      igdb_ids = r.igdb_ids, igdb_slugs = r.igdb_slugs, steam_ids = r.steam_ids,
      read_version = r.version, listed_version = greatest(i.listed_version, r.version), read_at = ${at}
    from jsonb_to_recordset(${tx.json(items.map(itemRow))}) as r(
      item text, version bigint, kind text, label text, release_year smallint,
      igdb_ids int[], igdb_slugs text[], steam_ids text[])
    where r.item = i.item`;
  const names = items.flatMap((item) => item.names.map((name) => ({ item: item.item, ...name })));
  await tx`
    insert into wikidata_names (item, name, language)
    select * from jsonb_to_recordset(${tx.json(names)}) as r(item text, name text, language text)`;
  const links = items.flatMap((item) => item.links.map((link) => ({ item: item.item, ...link })));
  await tx`
    insert into wikidata_links (item, kind, url)
    select * from jsonb_to_recordset(${tx.json(links)}) as r(item text, kind text, url text)`;
}

function itemRow(item: WikidataItem) {
  return {
    item: item.item,
    version: item.version,
    kind: item.kind,
    label: item.label,
    release_year: item.releaseYear,
    igdb_ids: item.igdbIds,
    igdb_slugs: item.igdbSlugs,
    steam_ids: item.steamIds,
  };
}
