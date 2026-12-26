import { createHash } from "node:crypto";
import { z } from "zod";
import { appGames } from "../catalog/search.ts";
import type { Database, Transaction } from "../db/client.ts";
import type { Changes } from "../taste/changes.ts";
import { MOST_GAMES, type Opinion, OPINIONS, type PlayState, STATES } from "../taste/verdicts.ts";
import { knownWords, takeWords } from "./list.ts";
import { knowsStates } from "./marks.ts";
import type { Grant } from "./oauth.ts";

export const gameNumber = z.int().positive().max(2147483647);
export const entry = z.strictObject({
  id: gameNumber, opinion: z.enum(OPINIONS).optional(), state: z.enum(STATES).optional(),
}).refine((item) => item.opinion || item.state);

interface Previous {
  id: number;
  opinion?: { word: Opinion | null; at: number };
  state?: { word: PlayState | null; at: number };
}
interface Result { id?: number; status: string }
interface Receipt { revision: number; previous: Previous[]; results: Result[]; undone?: Result[] }

async function permitted(tx: Transaction, grant: Grant, scope: string) {
  const rows = await tx`select from account_grants where id=${grant.id} and account_id=${grant.account} and access_hash=${grant.hash}
    and access_until>now() and expires_at>now() and ${scope}=any(scopes) for share`;
  return rows.count > 0;
}

export async function listPage(sql: Database, grant: Grant, after: number, limit: number) {
  return sql.begin(async (tx) => {
    if (!await permitted(tx, grant, "list:read")) return null;
    const rows = await tx<{ id: number; opinion: Opinion | null; state: PlayState | null }[]>`
      select game_id as id,nullif(verdict,'want') as opinion,state from
        (select game_id,verdict from account_verdicts where account_id=${grant.account}) v full join
        (select game_id,state from account_states where account_id=${grant.account}) s using(game_id)
      where game_id>${after} and (nullif(verdict,'want') is not null or state is not null) order by game_id limit ${limit + 1}`;
    return { results: rows.slice(0, limit), next: rows.length > limit ? rows[limit - 1]!.id : null };
  });
}

/** Lock the permission and the same list row as a device. No change can land between the snapshot, the write and its receipt. */
export async function batchList(sql: Database, grant: Grant, batch: string, input?: unknown[]) {
  const items = input?.map((value) => entry.safeParse(value).data);
  const digest = createHash("sha256").update(JSON.stringify(items ?? [])).digest("hex");
  const account = grant.account;
  const key = createHash("sha256").update(grant.id + batch).digest("hex");
  return sql.begin(async (tx) => {
    // A merge takes account locks before grants and list locks.
    await tx`select from accounts where id=${account} for key share`;
    if (!await permitted(tx, grant, "list:write")) return null;
    await knowsStates(tx);
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    const [list] = await tx<[{ revision: number }]>`select revision from account_lists where account_id=${account} for update`;
    const [stored] = await tx<{ receipt: Receipt; digest: string; valid: boolean }[]>`select receipt,digest,expires_at>now() as valid
      from account_batches where grant_id=${grant.id} and batch=${key}`;
    if (stored && !stored.valid) return null;
    if (items && stored) return stored.digest === digest ? { batch, results: stored.receipt.results, repeated: true, undone: !!stored.receipt.undone } : null;
    if (!items && !stored) return null;
    if (!items && stored?.receipt.undone) return { batch, results: stored.receipt.undone, repeated: true };

    const rows = items ?? stored?.receipt.previous;
    if (!rows) return null;
    const { previous, results } = await prepare(tx, account, rows, { base: list.revision, restoring: stored?.receipt.revision });
    const revision = list.revision + 1;
    if (items) {
      await tx`insert into account_batches (grant_id,batch,digest,receipt) values
        (${grant.id},${key},${digest},${JSON.stringify({ revision, previous, results })}::text::jsonb)`;
    } else if (stored) {
      await tx`update account_batches set receipt=${JSON.stringify({ ...stored.receipt, previous: [], undone: results })}::text::jsonb
        where grant_id=${grant.id} and batch=${key}`;
    }
    return { batch, results };
  });
}

type Item = z.infer<typeof entry> | Previous;
type Known = Awaited<ReturnType<typeof knownWords>>;
interface Step {
  base: number;
  restoring?: number;
  changed: number;
  counts: { opinions: number; states: number };
  changes: Changes;
  known: Known;
}

async function prepare(tx: Transaction, account: string, rows: (Item | undefined)[], versions: Pick<Step, "base" | "restoring">) {
  const ids = rows.flatMap((item) => item ? [item.id] : []);
  const available = new Set((await appGames(tx, ids)).map(({ id }) => id));
  const known = await knownWords({ tx, account }, ids);
  const changes: Changes = { games: [], states: [], traits: [], forget: null };
  const previous: Previous[] = [];
  const [{ now }] = await tx<[{ now: Date }]>`select clock_timestamp() as now`;
  const changed = now.getTime();
  const seen = new Set<number>();
  const [counts] = await tx<[{ opinions: number; states: number }]>`select
    (select count(*)::int from account_verdicts where account_id=${account} and verdict is not null) as opinions,
    (select count(*)::int from account_states where account_id=${account} and state is not null) as states`;
  const step = { ...versions, changed, counts, changes, known };
  const results = rows.map((item) => {
    if (!item || !available.has(item.id)) return { status: item ? "unknown_game" : "invalid" };
    const { id } = item;
    if (seen.has(id)) return { id, status: "duplicate" };
    seen.add(id);
    return { id, status: plan(step, item, previous) };
  });
  const revision = versions.base + 1;
  const { taken } = await takeWords({ tx, account, revision, forgotten: { at: 0, in: 0 }, ours: (time) => time }, changes);
  if (taken) await tx`update account_lists set revision=${revision} where account_id=${account}`;
  return { results, previous };
}

/** Undo compares revisions, even if a later device changed a word and then changed it back. */
function desired({ known, restoring }: Step, item: Item) {
  const state = known.states.get(item.id);
  const opinion = known.opinions.get(item.id);
  let setOpinion = typeof item.opinion === "object" ? item.opinion.word : item.opinion;
  let setState = typeof item.state === "object" ? item.state.word : item.state;
  let skipped = false;
  const want = state?.word === "want";
  if (restoring !== undefined) {
    if (item.state && state?.revision !== restoring) {
      skipped = true;
      setState = undefined;
    }
    // Restoring an opinion could otherwise end a newer wish to play again.
    if (item.opinion && (opinion?.revision !== restoring || (setOpinion && want && setState === undefined))) {
      skipped = true;
      setOpinion = undefined;
    }
  } else if (want && setOpinion && setState === undefined && setOpinion !== opinion?.word) setState = null;
  return { setOpinion, setState, skipped, opinion, state };
}

// Refuse new words at capacity rather than evict an unrelated game.
function fits(step: Step, wanted: ReturnType<typeof desired>) {
  const { setOpinion, setState, opinion, state } = wanted;
  const addsOpinion = !opinion?.word && state?.word !== "want" && (setOpinion || setState === "want");
  const addsState = !state?.word && setState;
  const { counts } = step;
  if ((addsOpinion && counts.opinions >= MOST_GAMES) || (addsState && counts.states >= MOST_GAMES)) return false;
  if (addsOpinion) counts.opinions++;
  if (addsState) counts.states++;
  return true;
}

function plan(step: Step, item: Item, previous: Previous[]) {
  const wanted = desired(step, item);
  if (!fits(step, wanted)) return "list_full";
  const { setOpinion, setState, skipped, opinion, state } = wanted;
  const { changed, base, changes } = step;
  const before: Previous = { id: item.id };
  const stamp = { id: item.id, changed, base, at: changed };
  if (setOpinion !== undefined && setOpinion !== opinion?.word) {
    before.opinion = previousWord(opinion, changed);
    changes.games.push({ ...stamp, opinion: setOpinion, verdict: setOpinion, ...(typeof item.opinion === "object" && { at: item.opinion.at }) });
  }
  if (needsState(setState, state?.word, before)) {
    before.state = previousWord(state, changed);
    changes.states.push({ ...stamp, state: setState, ...(typeof item.state === "object" && { at: item.state.at }) });
  }
  if (!before.opinion && !before.state) return skipped ? "changed_since" : "unchanged";
  previous.push(before);
  if (skipped) return "partly_undone";
  return step.restoring === undefined ? "saved" : "undone";
}

function previousWord<T>(row: { word: T | null; said: Date } | undefined, changed: number) {
  return { word: row?.word ?? null, at: row?.said.getTime() ?? changed };
}

function needsState(next: PlayState | null | undefined, current: PlayState | null | undefined, before: Previous): next is PlayState | null {
  return next !== undefined && (next !== current || (next === "want" && !!before.opinion));
}
