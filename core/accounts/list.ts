import { applyChanges, clockIsBehind, type GameChange, type ListAnswer, type ListQuestion, readChanges, type TraitChange } from "../taste/changes.ts";
import type { Database, Transaction } from "../db/client.ts";
import { EMPTY_FORM, isRecord, type Leaning, MOST_GAMES, MOST_TRAITS, type TasteForm, type Verdict } from "../taste/verdicts.ts";

/** Reads what a device sends, or null when it isn't a question about a list. */
export function readListQuestion(from: unknown): ListQuestion | null {
  if (!isRecord(from) || !(from.account === null || typeof from.account === "string")) return null;
  const [changes, { since, now }] = [readChanges(from.changes), from];
  if (!changes || !Number.isInteger(since) || (since as number) < 0 || typeof now !== "number" || !Number.isFinite(now)) return null;
  return { account: from.account, since: since as number, changes, now };
}

/**
 * Takes what somebody changed on one device into their list, and says what that
 * device has missed. The same changes can arrive twice, and count once.
 *
 * Whoever had the newest word before them and changed it is right, whatever
 * their clock says. When two devices changed the same thing without knowing of
 * each other, the later change counts.
 */
export async function syncList(sql: Database, account: string, question: ListQuestion): Promise<ListAnswer> {
  const answer = await answerList(sql, account, question);
  if (question.account !== null) return answer;
  const [row] = await sql<{ joined: string[] }[]>`select joined from accounts where id = ${account} and joined <> '{}'`;
  return { ...answer, ...row };
}

async function answerList(sql: Database, account: string, { since, changes, now }: ListQuestion): Promise<ListAnswer> {
  const isQuiet = !changes.forget && changes.games.length === 0 && changes.traits.length === 0;
  if (isQuiet) {
    // Most questions are this one: is there anything new?
    const [list] = await sql<{ revision: number }[]>`select revision from account_lists where account_id = ${account}`;
    if ((list?.revision ?? 0) === since) return { account, revision: since, now: Date.now() };
  }
  return sql.begin(async (tx) => {
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    const [list] = await tx<[{ revision: number; forgotten: Date | null; forgottenIn: number | null; now: Date }]>`
      select revision, forgotten_at as forgotten, forgotten_in as "forgottenIn", now() as now from account_lists where account_id = ${account} for update`;
    const revision = list.revision + 1;
    const behind = clockIsBehind(now, list.now.getTime());
    /** Their time as our clock would have said it, and never later than now. */
    const ours = (theirs: number) => Math.max(1, Math.min(list.now.getTime(), Math.round(theirs + behind)));
    let hasChanged = false;
    let forgotten = { at: list.forgotten?.getTime() ?? 0, in: list.forgottenIn ?? 0 };

    if (changes.forget) {
      const { base } = changes.forget;
      const at = ours(changes.forget.changed);
      const gone = [
        await tx`delete from account_verdicts where account_id = ${account} and (revision <= ${base} or changed_at <= ${new Date(at)})`,
        await tx`delete from account_leanings where account_id = ${account} and (revision <= ${base} or changed_at <= ${new Date(at)})`,
      ];
      hasChanged = gone.some(({ count }) => count > 0) || at > forgotten.at;
      if (at > forgotten.at) forgotten = { at, in: revision };
    }

    const known = new Map((await tx<Known[]>`select game_id as key, verdict as word, changed_at as changed, revision from account_verdicts where account_id = ${account} and game_id = any(${changes.games.map(({ id }) => id)}::int[])`).map((row) => [row.key, row]));
    const leanings = new Map((await tx<Known[]>`select trait as key, leaning as word, changed_at as changed, revision from account_leanings where account_id = ${account} and trait = any(${changes.traits.map(({ trait }) => trait)}::text[])`).map((row) => [row.key, row]));
    const counts = (change: GameChange | TraitChange, row: Known | undefined, word: string | null) => {
      const changed = ours(change.changed);
      if (row) return row.word !== word && (row.revision <= change.base || changed > row.changed.getTime());
      return word !== null && (changed > forgotten.at || change.base >= forgotten.in);
    };
    const games = changes.games.filter((change) => counts(change, known.get(change.id), change.verdict));
    const traits = changes.traits.filter((change) => counts(change, leanings.get(change.trait), change.leaning));
    const later = (change: GameChange | TraitChange, row: Known | undefined) => new Date(Math.max(ours(change.changed), row?.changed.getTime() ?? 0));

    if (games.length > 0) {
      const rows = games.map((change) => ({ account_id: account, game_id: change.id, verdict: change.verdict, said_at: new Date(ours(change.at)), changed_at: later(change, known.get(change.id)), revision }));
      for (const some of batches(rows)) {
        await tx`insert into account_verdicts ${tx(some)} on conflict (account_id, game_id) do update set
          verdict = excluded.verdict, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision`;
      }
      await keepNewest(tx, account);
    }
    if (traits.length > 0) {
      const rows = traits.map((change) => ({ account_id: account, trait: change.trait, leaning: change.leaning, changed_at: later(change, leanings.get(change.trait)), revision }));
      await tx`insert into account_leanings ${tx(rows)} on conflict (account_id, trait) do update set
        leaning = excluded.leaning, changed_at = excluded.changed_at, revision = excluded.revision`;
      await tx`delete from account_leanings where account_id = ${account} and trait in (
        select trait from account_leanings where account_id = ${account} order by changed_at desc offset ${2 * MOST_TRAITS})`;
    }
    hasChanged ||= games.length > 0 || traits.length > 0;
    if (hasChanged) {
      const [at, inRevision] = forgotten.at > 0 ? [new Date(forgotten.at), forgotten.in] : [null, null];
      await tx`update account_lists set revision = ${revision}, forgotten_at = ${at}, forgotten_in = ${inRevision} where account_id = ${account}`;
    }

    const answer = { account, revision: hasChanged ? revision : list.revision, now: list.now.getTime() };
    const hasAll = list.revision === since && games.length === changes.games.length && traits.length === changes.traits.length;
    return hasAll ? answer : { ...answer, form: await readList(tx, account) };
  });
}

interface Known {
  key: number | string;
  word: string | null;
  changed: Date;
  revision: number;
}

/** Everything that somebody has said, in the order in which they said it. */
export async function readList(sql: Database | Transaction, account: string): Promise<Pick<TasteForm, "games" | "traits" | "leant">> {
  const games = await sql<{ id: number; verdict: Verdict; at: Date }[]>`
    select game_id as id, verdict, said_at as at from account_verdicts where account_id = ${account} and verdict is not null order by said_at, game_id`;
  const traits = await sql<{ trait: string; leaning: Leaning; changed: Date }[]>`
    select trait, leaning, changed_at as changed from account_leanings where account_id = ${account} and leaning is not null order by trait`;
  const { goodplay: _, version: __, ...form } = applyChanges(
    { ...EMPTY_FORM, games: games.map(({ id, verdict, at }) => ({ id, verdict, at: at.getTime() })) },
    { forget: null, games: [], traits: traits.map(({ trait, leaning, changed }) => ({ trait, leaning, changed: changed.getTime(), base: 0 })) },
  );
  return form;
}

/** A list is as long as in a browser, and so is the list of words that were taken back. */
async function keepNewest(tx: Transaction, account: string): Promise<void> {
  await tx`
    delete from account_verdicts where account_id = ${account} and game_id in (
      select game_id from (select game_id, row_number() over (partition by verdict is null order by said_at desc, game_id desc) as place from account_verdicts where account_id = ${account}) p
      where place > ${MOST_GAMES})`;
}

/** A question to the database can carry 65,534 values. */
function* batches<T>(rows: T[], size = 1000): Generator<T[]> {
  for (let from = 0; from < rows.length; from += size) yield rows.slice(from, from + size);
}
