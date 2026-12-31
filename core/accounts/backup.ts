import type { Imported } from "../taste/imported.ts";
import { readdir, rm } from "node:fs/promises";
import { join } from "node:path";
import { type BackupKind, readLines, writeLines } from "../db/backup.ts";
import type { Database, Transaction } from "../db/client.ts";
import { knowsStates } from "./marks.ts";

export const ACCOUNT_BACKUP: BackupKind = { kind: "goodplay-accounts", format: 1 };
const BATCH = 200;
/** Whoever deletes their account is still in the backups. They are thrown away after so many days. */
export const KEEP_BACKUPS = 30;
const NAME = /^accounts-(\d{4}-\d\d-\d\d)T[\d-]+\.jsonl\.gz$/;
/** A device takes only a newer list than the one that it has, so a restored one has to be that. */
const NEWER_BY = 10_000;

/** One person. Their games have the number that they have at IGDB, because ours change when a catalog is built from nothing. */
interface AccountLine {
  is: "account";
  id: string;
  email: string;
  created: string;
  /** Accounts that have become this one. */
  joined: string[];
  ways: { id: string; way: string; their: string; password: string | null; created: string }[];
  revision: number;
  collections?: { key: string; revision: number; changed: string; blocked: boolean; book: import("../lists.ts").Book | null }[];
  steam?: Imported[];
  steamRevision?: number;
  forgotten: { at: string; in: number } | null;
  games: { igdb: number; verdict: string | null; said: string; changed: string; revision: number }[];
  /** Missing in a backup from before there were states. */
  states?: { igdb: number; state: string | null; said: string; changed: string; revision: number }[];
  traits: { trait: string; leaning: string | null; changed: string; revision: number }[];
}

/** Writes everybody with an account to one file, as it was at one moment. Only its owner can read the file. Nobody stays signed in through it. */
export async function writeAccounts(sql: Database, path: string, now = new Date()): Promise<{ accounts: number }> {
  let accounts = 0;
  await sql.begin("isolation level repeatable read read only", async (tx) => {
    const lines = async function* () {
      const rows = tx<AccountLine[]>`
        select 'account' as is, a.id, a.email, a.created_at::text as created, a.joined,
          coalesce((select jsonb_agg(jsonb_build_object('id', w.id, 'way', w.way, 'their', w.their_id, 'password', w.password, 'created', w.created_at) order by w.created_at)
            from account_ways w where w.account_id = a.id), '[]') as ways,
          coalesce(l.revision, 0) as revision,
          coalesce((select jsonb_agg(jsonb_build_object('key', c.list_id, 'revision', c.revision, 'changed', c.changed_at, 'blocked', c.blocked,
            'book', case when c.book is not null then jsonb_set(c.book - 'audience', '{items}', coalesce((
              select jsonb_agg(jsonb_set(i.item, '{id}', to_jsonb(g.igdb_id)) order by i.n)
              from jsonb_array_elements(c.book->'items') with ordinality as i(item,n) join games g on g.id=(i.item->>'id')::int
            ),'[]')) end) order by c.list_id) from account_collections c where c.account_id=a.id),'[]') as collections,
          coalesce(l.steam_revision, 0) as "steamRevision",
          coalesce((select jsonb_agg(jsonb_build_array(g.igdb_id, s.entry->1, s.entry->2) order by s.n)
            from jsonb_array_elements(l.steam_games) with ordinality as s(entry, n) join games g on g.id = (s.entry->>0)::int), '[]') as steam,
          case when l.forgotten_at is not null then jsonb_build_object('at', l.forgotten_at, 'in', l.forgotten_in) end as forgotten,
          coalesce((select jsonb_agg(jsonb_build_object('igdb', g.igdb_id, 'verdict', v.verdict, 'said', v.said_at, 'changed', v.changed_at, 'revision', v.revision) order by v.said_at)
            from account_verdicts v join games g on g.id = v.game_id where v.account_id = a.id), '[]') as games,
          coalesce((select jsonb_agg(jsonb_build_object('igdb', g.igdb_id, 'state', s.state, 'said', s.said_at, 'changed', s.changed_at, 'revision', s.revision) order by s.said_at)
            from account_states s join games g on g.id = s.game_id where s.account_id = a.id), '[]') as states,
          coalesce((select jsonb_agg(jsonb_build_object('trait', t.trait, 'leaning', t.leaning, 'changed', t.changed_at, 'revision', t.revision) order by t.trait)
            from account_leanings t where t.account_id = a.id), '[]') as traits
        from accounts a left join account_lists l on l.account_id = a.id order by a.created_at, a.id`.cursor(BATCH);
      for await (const some of rows) {
        accounts += some.length;
        yield* some;
      }
    };
    await writeLines(path, ACCOUNT_BACKUP, lines(), { now, mode: 0o600 });
  });
  return { accounts };
}

export interface RestoredAccounts {
  accounts: number;
  /** Accounts that are in the database already. Those stay as they are. */
  alreadyThere: number;
  /** List entries for games that this catalog doesn't know. */
  missing: number;
}

/** Puts the accounts of a backup back that aren't there. Either all of it goes in or, with a damaged file, nothing. */
export function restoreAccounts(sql: Database, path: string): Promise<RestoredAccounts> {
  return sql.begin(async (tx) => {
    const restored: RestoredAccounts = { accounts: 0, alreadyThere: 0, missing: 0 };
    for await (const line of readLines<AccountLine>(path, ACCOUNT_BACKUP)) {
      const { count } = await tx`insert into accounts (id, email, email_verified, created_at, joined) values (${line.id}, ${line.email}, true, ${line.created}, ${line.joined}) on conflict do nothing`;
      if (count === 0) {
        restored.alreadyThere += 1;
        continue;
      }
      restored.accounts += 1;
      restored.missing += await restoreCollections(tx, line);
      await tx`
        insert into account_ways (id, account_id, way, their_id, password, created_at)
        select w.id, ${line.id}, w.way, w.their, w.password, w.created
        from jsonb_to_recordset(${tx.json(line.ways as never)}) as w(id text, way text, their text, password text, created timestamptz) on conflict do nothing`;
      const [{ kept }] = await tx<[{ kept: number }]>`
        insert into account_lists (account_id, revision, forgotten_at, forgotten_in, steam_revision, steam_games)
        values (${line.id}, ${line.revision + NEWER_BY}, ${line.forgotten?.at ?? null}, ${line.forgotten?.in ?? null},
          ${(line.steamRevision ?? 0) + NEWER_BY},
          coalesce((select jsonb_agg(jsonb_build_array(g.id, s.entry->1, s.entry->2) order by s.n)
            from jsonb_array_elements(${tx.json(line.steam ?? [])}::jsonb) with ordinality as s(entry, n) join games g on g.igdb_id = (s.entry->>0)::int), '[]'))
        returning jsonb_array_length(steam_games) as kept`;
      restored.missing += (line.steam?.length ?? 0) - kept;
      // Without states "want to play" is still a verdict, and the database makes a state of it.
      await knowsStates(tx, line.states !== undefined);
      const games = await tx`
        insert into account_verdicts (account_id, game_id, verdict, said_at, changed_at, revision)
        select ${line.id}, g.id, v.verdict, v.said, v.changed, v.revision
        from jsonb_to_recordset(${tx.json(line.games as never)}) as v(igdb int, verdict text, said timestamptz, changed timestamptz, revision int)
        join games g on g.igdb_id = v.igdb`;
      const states = await tx`
        insert into account_states (account_id, game_id, state, said_at, changed_at, revision)
        select ${line.id}, g.id, s.state, s.said, s.changed, s.revision
        from jsonb_to_recordset(${tx.json((line.states ?? []) as never)}) as s(igdb int, state text, said timestamptz, changed timestamptz, revision int)
        join games g on g.igdb_id = s.igdb`;
      if (games.count < line.games.length || states.count < (line.states?.length ?? 0)) restored.missing += await wordsMissing(tx, line);
      await tx`
        insert into account_leanings (account_id, trait, leaning, changed_at, revision)
        select ${line.id}, t.trait, t.leaning, t.changed, t.revision
        from jsonb_to_recordset(${tx.json(line.traits as never)}) as t(trait text, leaning text, changed timestamptz, revision int)`;
    }
    return restored;
  });
}

/** The mark of "want to play" is no word of its own. */
async function wordsMissing(tx: Transaction, { games, states = [] }: AccountLine): Promise<number> {
  const words = [...games.filter(({ igdb, verdict }) => verdict !== "want" || !states.some((said) => said.igdb === igdb)), ...states].map(({ igdb }) => igdb);
  const [{ missing }] = await tx<[{ missing: number }]>`select count(*)::int as missing from unnest(${words}::int[]) as word(igdb) where not exists (select from games g where g.igdb_id = word.igdb)`;
  return missing;
}

/** Throws away our own backups that are too old. Gives their names. */
export async function dropOldBackups(folder: string, now = new Date()): Promise<string[]> {
  const oldest = new Date(now.getTime() - KEEP_BACKUPS * 86_400_000).toISOString().slice(0, 10);
  const old = (await readdir(folder)).filter((name) => (NAME.exec(name)?.[1] ?? oldest) < oldest);
  for (const name of old) await rm(join(folder, name));
  return old;
}
export const backupName = (now = new Date()) => `accounts-${now.toISOString().slice(0, 19).replaceAll(":", "-")}.jsonl.gz`;
export { keepSurvivors, leaveRoom } from "./expiry.ts";

async function restoreCollections(tx: Transaction, line: AccountLine) {
  let missing = 0;
  for (const row of line.collections ?? []) {
    const [copy] = await tx`insert into account_collections(account_id,list_id,revision,changed_at,blocked,book)
      values (${line.id},${row.key},${row.revision+NEWER_BY},${row.changed},${row.blocked},
      ${row.book ? tx`jsonb_set(${tx.json(row.book as never)}::jsonb,'{items}',coalesce((
        select jsonb_agg(jsonb_set(i.item,'{id}',to_jsonb(g.id)) order by i.n)
        from jsonb_array_elements(${tx.json(row.book.items as never)}::jsonb) with ordinality as i(item,n) join games g on g.igdb_id=(i.item->>'id')::int
      ),'[]'))` : null})
      returning jsonb_array_length(book->'items') as kept`;
    if (row.book) missing += row.book.items.length - Number(copy?.kept ?? 0);
  }
  return missing;
}
