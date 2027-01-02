import { readSteamList } from "../taste/imported.ts";
import { exchangeSteam } from "./imported.ts";
import {
  apart, applyChanges, type Changes, clockIsBehind, hasChanges, isRevision, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES, type OpinionChange, readChanges, type StateWord, type TraitChange,
} from "../taste/changes.ts";
import type { Database, Transaction } from "../db/client.ts";
import { EMPTY_FORM, isRecord, type Leaning, MOST_TRAITS, type Opinion, type PlayState, type TasteForm, type Verdict } from "../taste/verdicts.ts";
import { keepNewest, knowsStates, markWants } from "./marks.ts";

/** Reads what a device sends, or null when it isn't a question about a list, or more than goes in one. */
export function readListQuestion(from: unknown): ListQuestion | null {
  if (!isRecord(from) || !(from.account === null || typeof from.account === "string")) return null;
  const [changes, { since, now }] = [readChanges(from.changes), from];
  if (!changes || !isRevision(since) || typeof now !== "number" || !Number.isFinite(now)) return null;
  if (changes.games.length + changes.states.length + changes.traits.length > MOST_AT_ONCE) return null;
  const question: ListQuestion = { account: from.account, since, changes, now };
  if (from.steam === undefined) return question;
  return withSteam(question, from.steam);
}

function withSteam(question: ListQuestion, raw: unknown): ListQuestion | null {
  if (!isRecord(raw) || !isRevision(raw.revision)) return null;
  if (raw.games === undefined) return { ...question, steam: { revision: raw.revision } };
  const steam = readSteamList(raw);
  if (!steam || !question.account) return null;
  const { merge } = raw;
  if (merge !== undefined && (merge !== true || !steam.games.length || hasChanges(question.changes))) return null;
  return { ...question, steam: { ...steam, ...(merge && { merge }) } };
}

/**
 * Takes what somebody changed on one device into their list, and says what that
 * device has missed. The same changes can arrive twice, and count once.
 *
 * Whoever had the newest word before them and changed it is right, whatever
 * their clock says. When two devices changed the same thing without knowing of
 * each other, the later change counts. `importsSteam` says whether new games from Steam are taken.
 */
export async function syncList(sql: Database, account: string, question: ListQuestion, importsSteam = true): Promise<ListAnswer> {
  const answer = await answerList(sql, account, question, importsSteam);
  // A new browser must distinguish an empty account from an older writer.
  if (question.account === null && question.steam && !answer.steam) answer.steam = { revision: 0, games: [] };
  if (question.account !== null) return answer;
  const [row] = await sql<{ joined: string[] }[]>`select joined from accounts where id = ${account} and joined <> '{}'`;
  return { ...answer, ...row };
}

async function answerList(sql: Database, account: string, { since, changes, now, steam }: ListQuestion, importsSteam: boolean): Promise<ListAnswer> {
  if (!hasChanges(changes) && !steam?.games) {
    // Most questions are this one: is there anything new?
    const [list] = await sql<{ revision: number; library: number }[]>`select revision, steam_revision as library from account_lists where account_id = ${account}`;
    if ((list?.revision ?? 0) === since && (!steam || steam.revision === (list?.library ?? 0))) return { account, revision: since, now: Date.now(), states: true };
  }
  return sql.begin(async (tx) => {
    await knowsStates(tx);
    await tx`insert into account_lists (account_id) values (${account}) on conflict do nothing`;
    const [list] = await tx<[{ revision: number; library: number; forgotten: Date | null; forgottenIn: number | null; now: Date }]>`
      select revision, steam_revision as library, forgotten_at as forgotten, forgotten_in as "forgottenIn", now() as now from account_lists where account_id = ${account} for update`;
    const revision = list.revision + 1;
    const behind = clockIsBehind(now, list.now.getTime());
    const before = { at: list.forgotten?.getTime() ?? 0, in: list.forgottenIn ?? 0 };
    const taking: Taking = {
      tx, account, revision, forgotten: before,
      ours: (theirs) => Math.max(1, Math.min(list.now.getTime(), Math.round(theirs + behind))),
    };
    if (changes.forget) taking.forgotten = await forget(taking, changes.forget);
    const words = await takeWords(taking, changes);
    const traits = await takeTraits(taking, changes.traits);
    const hasChanged = taking.forgotten !== before || words.taken > 0 || traits > 0;
    if (hasChanged) {
      const { forgotten } = taking;
      const [at, inRevision] = forgotten.at > 0 ? [new Date(forgotten.at), forgotten.in] : [null, null];
      await tx`update account_lists set revision = ${revision}, forgotten_at = ${at}, forgotten_in = ${inRevision} where account_id = ${account}`;
    }
    const answer: ListAnswer = { account, revision: hasChanged ? revision : list.revision, now: list.now.getTime(), states: true };
    if (steam && (steam.games || steam.revision !== list.library)) answer.steam = await exchangeSteam(tx, account, list.library, steam, importsSteam);
    const hasAll = list.revision === since && words.isAsTheySay && traits === changes.traits.length;
    return hasAll ? answer : { ...answer, form: await readList(tx, account) };
  });
}

/** What goes for all changes of one question. */
interface Taking {
  tx: Transaction;
  account: string;
  revision: number;
  /** When and in which revision everything was forgotten. */
  forgotten: { at: number; in: number };
  /** Their time as our clock would have said it, and never later than now. */
  ours: (theirs: number) => number;
}

interface Known<Word = string> {
  key: number | string;
  word: Word | null;
  changed: Date;
  revision: number;
}

/** Gives the same as before when it was known already and nothing was left of it. */
async function forget({ tx, account, revision, forgotten, ours }: Taking, { changed, base }: { changed: number; base: number }): Promise<Taking["forgotten"]> {
  const at = ours(changed);
  const gone = [
    await tx`update account_collections set book=null, public_key=null, hidden_key=null, changed_at=now(), revision=revision+1 where account_id=${account} and changed_at<=${new Date(at)}`,
    await tx`delete from account_states where account_id = ${account} and (revision <= ${base} or changed_at <= ${new Date(at)})`,
    await tx`delete from account_verdicts v where account_id = ${account} and (revision <= ${base} or changed_at <= ${new Date(at)})
      and (verdict is distinct from 'want' or not exists (select from account_states s where s.account_id = v.account_id and s.game_id = v.game_id and s.state = 'want'))`,
    await tx`delete from account_leanings where account_id = ${account} and (revision <= ${base} or changed_at <= ${new Date(at)})`,
  ];
  await markWants(tx, account);
  if (at > forgotten.at) return { at, in: revision };
  return gone.some(({ count }) => count > 0) ? { ...forgotten } : forgotten;
}

/** The one who had the newest word before them is right, and otherwise the later one. Two halves of one step have the same time. */
function counts({ forgotten, ours }: Taking, change: { changed: number; base: number }, row: Known | undefined, word: string | null): boolean {
  const changed = ours(change.changed);
  if (row) return row.word !== word && (row.revision <= change.base || changed >= row.changed.getTime());
  return word !== null && (changed > forgotten.at || change.base >= forgotten.in);
}

/** Takes in what was said about games: opinions and states, each for itself. */
export async function takeWords(taking: Taking, changes: Pick<Changes, "games" | "states">): Promise<{ taken: number; isAsTheySay: boolean }> {
  const { tx, account } = taking;
  if (changes.games.length + changes.states.length === 0) return { taken: 0, isAsTheySay: true };
  const { opinions, states } = apart(changes);
  const known = await knownWords(taking, [...opinions.keys(), ...states.keys()]);
  const newOpinions = [...opinions.values()].flatMap((change) => opinionRow(taking, change, known.opinions.get(change.id)));
  for (const { game_id: id, changed_at: changed, asked } of newOpinions) {
    // In an older version an opinion took the place of "want to play", whatever the clocks say.
    const before = known.states.get(id);
    const ends = asked.isOld && asked.opinion !== null && before?.word === "want" && before.revision <= asked.base && !states.has(id);
    if (ends) states.set(id, { id, state: null, at: changed.getTime(), changed: changed.getTime(), base: asked.base });
  }
  const saidNow = new Map(newOpinions.map((row) => [row.game_id, row]));
  const newStates = [...states.values()].flatMap((change) => stateRow(taking, change, known, saidNow.get(change.id)));
  if (newOpinions.length > 0) {
    await tx`insert into account_verdicts ${tx(newOpinions, "account_id", "game_id", "verdict", "said_at", "changed_at", "revision")} on conflict (account_id, game_id) do update set
      verdict = excluded.verdict, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision`;
  }
  if (newStates.length > 0) {
    await tx`insert into account_states ${tx(newStates)} on conflict (account_id, game_id) do update set
      state = excluded.state, said_at = excluded.said_at, changed_at = excluded.changed_at, revision = excluded.revision`;
  }
  const taken = newOpinions.length + newStates.length;
  if (taken > 0) {
    await markWants(tx, account);
    await keepNewest(tx, account);
  }
  return { taken, isAsTheySay: await isAsTheySay(taking, changes) };
}

interface KnownWords {
  opinions: Map<number, Known<Opinion> & { said: Date }>;
  states: Map<number, Known<PlayState> & { said: Date }>;
}

/** What the list says about these games so far. A mark isn't an opinion, and one that never had a revision says that there never was any. */
export async function knownWords({ tx, account }: Pick<Taking, "tx" | "account">, ids: number[]): Promise<KnownWords> {
  const opinions = await tx<(Known<Opinion> & { key: number; said: Date })[]>`
    select game_id as key, nullif(verdict, 'want') as word, said_at as said, changed_at as changed, revision from account_verdicts where account_id = ${account} and game_id = any(${ids}::int[]) and revision > 0`;
  const states = await tx<(Known<PlayState> & { key: number; said: Date })[]>`
    select game_id as key, state as word, said_at as said, changed_at as changed, revision from account_states where account_id = ${account} and game_id = any(${ids}::int[])`;
  return { opinions: new Map(opinions.map((row) => [row.key, row])), states: new Map(states.map((row) => [row.key, row])) };
}

/** The row for an opinion that counts, or none. */
function opinionRow(taking: Taking, change: OpinionChange, before: Known<Opinion> | undefined) {
  const { account, revision, ours } = taking;
  if (!counts(taking, change, before, change.opinion)) return [];
  return [{ account_id: account, game_id: change.id, verdict: change.opinion, said_at: new Date(ours(change.at)), changed_at: latest(ours(change.changed), before?.changed), revision, asked: change }];
}

function beforeWish(change: StateWord, opinion: (Known<Opinion> & { said: Date }) | undefined, saidNow: ReturnType<typeof opinionRow>[number] | undefined) {
  if (saidNow && saidNow.asked.changed <= change.changed) return { word: saidNow.verdict, said: saidNow.said_at, changed: saidNow.changed_at };
  return opinion && opinion.revision <= change.base ? opinion : null;
}

/** The row for a state that counts, or none. `saidNow` is the opinion about the same game that came with it. */
function stateRow(taking: Taking, change: StateWord, known: KnownWords, saidNow: ReturnType<typeof opinionRow>[number] | undefined) {
  const { account, revision, ours } = taking;
  const [before, opinion] = [known.states.get(change.id), known.opinions.get(change.id)];
  if (change.isMark && (before?.word !== "want" || opinion?.word)) return [];
  // Saying both together renews a wish that the new opinion would otherwise end.
  const renews = change.state === "want" && before?.word === "want" && saidNow && saidNow.asked.changed <= change.changed && before.revision <= change.base;
  if (!renews && !counts(taking, change, before, change.state)) return [];
  let [said, changed] = [ours(change.at), latest(ours(change.changed), before?.changed)];
  if (change.state === "want") {
    // Whoever knew the opinion wanted to play it after that, and so did whoever said both at once.
    const after = beforeWish(change, opinion, saidNow);
    if (after) {
      // Taking back an opinion must not give an earlier wish a new date.
      if (after.word) said = Math.max(said, after.said.getTime() + 1);
      changed = latest(changed.getTime(), after.changed);
    }
  }
  return [{ account_id: account, game_id: change.id, state: change.state, said_at: new Date(said), changed_at: changed, revision }];
}

const latest = (at: number, ...others: (Date | undefined)[]) => new Date(Math.max(at, ...others.map((other) => other?.getTime() ?? 0)));

/** Whether the list says now what the device believes. A word can have ended another one, or come too late. */
async function isAsTheySay({ tx, account }: Taking, { games, states }: Pick<Changes, "games" | "states">): Promise<boolean> {
  const words = async (table: "account_verdicts" | "account_states", column: "verdict" | "state", ids: number[]) =>
    new Map((await tx<{ id: number; word: string | null }[]>`select game_id as id, ${tx(column)} as word from ${tx(table)} where account_id = ${account} and game_id = any(${ids}::int[])`).map(({ id, word }) => [id, word]));
  const [marked, stood] = [await words("account_verdicts", "verdict", games.map(({ id }) => id)), await words("account_states", "state", states.map(({ id }) => id))];
  return games.every(({ id, verdict }) => (marked.get(id) ?? null) === verdict) && states.every(({ id, state }) => (stood.get(id) ?? null) === state);
}

/** Gives how many of them count. */
async function takeTraits(taking: Taking, changes: TraitChange[]): Promise<number> {
  const { tx, account, revision, ours } = taking;
  if (changes.length === 0) return 0;
  const known = new Map((await tx<Known[]>`select trait as key, leaning as word, changed_at as changed, revision from account_leanings where account_id = ${account} and trait = any(${changes.map(({ trait }) => trait)}::text[])`).map((row) => [row.key, row]));
  const rows = changes.filter((change) => counts(taking, change, known.get(change.trait), change.leaning))
    .map((change) => ({ account_id: account, trait: change.trait, leaning: change.leaning, changed_at: latest(ours(change.changed), known.get(change.trait)?.changed), revision }));
  if (rows.length === 0) return 0;
  await tx`insert into account_leanings ${tx(rows)} on conflict (account_id, trait) do update set
    leaning = excluded.leaning, changed_at = excluded.changed_at, revision = excluded.revision`;
  await tx`delete from account_leanings where account_id = ${account} and trait in (
    select trait from account_leanings where account_id = ${account} order by changed_at desc offset ${2 * MOST_TRAITS})`;
  return rows.length;
}

/** Everything that somebody has said, in the order in which they said it. */
export async function readList(sql: Database | Transaction, account: string): Promise<Pick<TasteForm, "games" | "states" | "traits" | "leant">> {
  const games = await sql<{ id: number; verdict: Verdict; at: Date }[]>`
    select game_id as id, verdict, said_at as at from account_verdicts where account_id = ${account} and verdict is not null order by said_at, game_id`;
  const states = await sql<{ id: number; state: PlayState; at: Date }[]>`
    select game_id as id, state, said_at as at from account_states where account_id = ${account} and state is not null order by said_at, game_id`;
  const traits = await sql<{ trait: string; leaning: Leaning; changed: Date }[]>`
    select trait, leaning, changed_at as changed from account_leanings where account_id = ${account} and leaning is not null order by trait`;
  const { goodplay: _, version: __, ...form } = applyChanges(
    { ...EMPTY_FORM, games: games.map(({ id, verdict, at }) => ({ id, verdict, at: at.getTime() })), ...(states.length > 0 && { states: states.map(({ id, state, at }) => ({ id, state, at: at.getTime() })) }) },
    { ...NO_CHANGES, traits: traits.map(({ trait, leaning, changed }) => ({ trait, leaning, changed: changed.getTime(), base: 0 })) },
  );
  return form;
}
