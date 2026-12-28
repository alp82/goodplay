import type { Database, Queryable } from "../db/client.ts";
import { LOCK, withLock } from "../db/locks.ts";
import { sureIds } from "../matching/counts.ts";
import { type CallOptions, type Ended, MAX_ERRORS, openLine } from "./calls.ts";
import { ITEMS_AT_ONCE, type SteamClient, type StoreItem } from "./client.ts";
import { isGerman, withoutMarks } from "./german.ts";

const DAY = 24 * 60 * 60 * 1000;
/** Days. Ages and descriptions hardly ever change, and all apps together are 3,300 calls. */
export const ASK_AGAIN_AFTER = 90;
/** So many apps are looked up at a time. Finding the next ones takes a second or two, more than an answer does. */
const AT_ONCE = 1_000;

export interface StoreSyncOptions extends CallOptions {
  client: SteamClient;
}

export interface StoreSyncResult {
  calls: number;
  /** Apps that Steam answered about, and those of them with an age and with a German text. */
  asked: number;
  ages: number;
  german: number;
  ended: Ended | "nothing left" | "too many errors";
}

/**
 * Asks Steam's shop in Germany from which age each game is, and for its short
 * description in German: new apps first, the best known of them at the front,
 * then the oldest answers. Each answer is stored before the next question.
 */
export function syncSteamStore(options: StoreSyncOptions): Promise<StoreSyncResult> {
  return withLock(options.sql, LOCK.steam, "Another Steam run is working on this database.", () => sync(options));
}

async function sync(options: StoreSyncOptions): Promise<StoreSyncResult> {
  const { sql, client, now = () => new Date(), log = () => {} } = options;
  const line = await openLine(options);
  const found = { asked: 0, ages: 0, german: 0 };
  const failed: string[] = [];
  let errors = 0;
  let waiting: string[] = [];
  for (;;) {
    if (waiting.length === 0) waiting = await dueInStore(sql, now(), { without: failed, most: AT_ONCE });
    const apps = waiting.slice(0, ITEMS_AT_ONCE);
    waiting = waiting.slice(ITEMS_AT_ONCE);
    const answer = apps.length === 0 ? "nothing left" : await line.ask(() => client.storeItems(apps));
    if (typeof answer === "string") return { calls: line.calls, ...found, ended: answer };
    if (answer.kind === "error") {
      log(`Steam's shop: ${answer.reason}`);
      failed.push(...apps);
      errors += 1;
      if (errors >= MAX_ERRORS) return { calls: line.calls, ...found, ended: "too many errors" };
      continue;
    }
    errors = 0;
    const said = answer.items.map((item) => ({ ...item, german: item.description !== null && isGerman(item.description) ? item.description : null }));
    await keep(sql, apps, said, now());
    found.asked += apps.length;
    found.ages += said.filter(({ age }) => age !== null).length;
    found.german += said.filter(({ german }) => german !== null).length;
    if (line.calls % 100 === 0) log(`${line.calls} questions asked about ${found.asked} apps: ${found.ages} ages, ${found.german} German texts`);
  }
}

/** The next apps to ask about, without `most` as many as go into one question. Add-ons have no page and no age, so nobody asks about them. */
export async function dueInStore(sql: Queryable, now: Date, { without = [], most = ITEMS_AT_ONCE }: { without?: string[]; most?: number } = {}): Promise<string[]> {
  const rows = await sql<{ app: string }[]>`
    select e.external_id as app
    from ${sureIds(sql, "steam")} e
    join games g on g.id = e.game_id and g.removed_at is null
    left join steam_store s on s.app_id = e.external_id
    left join foldings f on f.game_id = g.id
    left join catalog c on c.game_id = coalesce(f.main_game_id, g.id)
    where f.kind is distinct from 'addon' and (s.app_id is null or s.asked_at <= ${new Date(now.getTime() - ASK_AGAIN_AFTER * DAY)})
      and e.external_id ~ '^[1-9][0-9]{0,9}$' and e.external_id <> all(${without}::text[])
    order by s.asked_at nulls first, c.popularity desc nulls last, e.id limit ${most}`;
  return rows.map(({ app }) => app);
}

/** How Steam describes a game in German: its own page there, or else the best that a port or an edition has. Null where Steam has only another language. */
export async function germanTextOf(sql: Queryable, gameId: number): Promise<string | null> {
  const [found] = await sql<{ german: string }[]>`
    select s.german from ${sureIds(sql, "steam")} e
    join steam_store s on s.app_id = e.external_id and s.german is not null
    left join foldings f on f.game_id = e.game_id
    where e.game_id = ${gameId} or (f.main_game_id = ${gameId} and f.kind in ('port', 'edition'))
    order by e.game_id = ${gameId} desc, f.kind = 'port' desc, e.game_id, e.id limit 1`;
  return found ? withoutMarks(found.german) : null;
}

/** All that were asked about have had their turn. Where Steam says nothing now, what it said before stays. */
async function keep(sql: Database, apps: string[], said: (StoreItem & { german: string | null })[], at: Date): Promise<void> {
  const of = new Map(said.map((item) => [item.appId, item]));
  const rows = apps.map((app) => ({ app_id: app, age: of.get(app)?.age ?? null, german: of.get(app)?.german ?? null }));
  await sql`
    insert into steam_store (app_id, age, german, asked_at)
    select app_id, age, german, ${at} from jsonb_to_recordset(${sql.json(rows)}) as r(app_id text, age smallint, german text)
    on conflict (app_id) do update set
      age = coalesce(excluded.age, steam_store.age), german = coalesce(excluded.german, steam_store.german), asked_at = excluded.asked_at`;
}
