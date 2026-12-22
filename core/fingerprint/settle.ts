import type { Database, Queryable, Transaction } from "../db/client.ts";
import type { Judgement, TraitValue } from "./answer.ts";
import { HIGHEST_SCORE, type Trait, type TraitList } from "./definition.ts";
import { readList, takeTurn } from "./lists.ts";

/** Two scores this far apart tell different stories. A rubric's steps are three or four points apart. */
export const CLASH_FROM = 5;
/**
 * From this share of what either of two writers found, a third one decides. In
 * trials with a list of 400 traits, two writers clashed on one trait in a
 * hundred, and answers about different games on thirty.
 */
export const DISPUTED_FROM = 0.05;
const BATCH = 1000;

export interface Settled {
  /** A score is the middle of all scores, so with two answers it can be a half. */
  traits: Record<string, TraitValue>;
  unknown: string[];
  /** How many answers it was made from. */
  answers: number;
  /** The traits on which two answers contradict each other. */
  clashes: string[];
  /** There are only two answers, and they contradict each other too often. */
  disputed: boolean;
}

/**
 * Makes one fingerprint out of the answers about a game. Writers who barely
 * know it don't count, and a trait goes by those who could judge it. The middle
 * score counts, and flags and choices need more than half. When exactly half
 * say yes, the trait stays unknown.
 */
export function settle(list: TraitList, judgements: Judgement[]): Settled | null {
  const usable = judgements.filter((judgement) => judgement.knows !== "barely");
  if (usable.length === 0) return null;
  const traits: Record<string, TraitValue> = {};
  const unknown: string[] = [];
  const clashes: string[] = [];
  let found = 0;
  for (const trait of list.traits.values()) {
    const values = valuesOf(trait, usable);
    const value = trait.kind === "choices" ? combineChoices(trait, usable) : combine(trait, values);
    if (value !== null && value !== "half") traits[trait.address] = value;
    // Nobody could judge it, or exactly half said yes.
    if (values.length === 0 || value === "half") unknown.push(trait.address);
    if (usable.some((judgement) => trait.address in judgement.traits)) found += 1;
    if (values.length === 2 && clash(values[0]!, values[1]!)) clashes.push(trait.address);
  }
  return {
    traits, unknown, clashes, answers: usable.length,
    disputed: usable.length === 2 && clashes.length > 0 && clashes.length >= found * DISPUTED_FROM,
  };
}

/** What each writer said about a trait, with null for "not there". Those who couldn't judge all of it are left out. */
function valuesOf(trait: Trait, judgements: Judgement[]): (TraitValue | null)[] {
  return judgements.flatMap(({ traits, unknown }) => (unknown.includes(trait.address) ? [] : [traits[trait.address] ?? null]));
}

function combine(trait: Trait, values: (TraitValue | null)[]): number | true | null | "half" {
  if (values.length === 0) return null;
  if (trait.kind === "score") {
    const scores = values.map((value) => (value as number | null) ?? 0).toSorted((a, b) => a - b);
    const middle = scores.length / 2;
    return (scores[Math.floor(middle)]! + scores[Math.ceil(middle) - 1]!) / 2 || null;
  }
  const yes = values.filter((value) => value === true).length;
  return yes > values.length / 2 ? true : yes === values.length / 2 ? "half" : null;
}

/** Every choice is a question of its own. Who can't judge the trait still votes for the choices they are certain of. */
function combineChoices(trait: Trait, judgements: Judgement[]): string[] | null | "half" {
  const votes = trait.choices.map(({ key }) => {
    const chose = ({ traits }: Judgement) => ((traits[trait.address] as string[] | undefined) ?? []).includes(key);
    const yes = judgements.filter(chose).length;
    return { key, yes, half: judgements.filter((judgement) => chose(judgement) || !judgement.unknown.includes(trait.address)).length / 2 };
  });
  const chosen = votes.filter(({ yes, half }) => yes > half).map(({ key }) => key);
  if (chosen.length > 0) return chosen;
  return votes.some(({ yes, half }) => yes > 0 && yes === half) ? "half" : null;
}

/** From 0 for the same to 1 for the opposite. */
export function difference(a: TraitValue | null, b: TraitValue | null): number {
  if (Array.isArray(a) || Array.isArray(b)) {
    const [one, other] = [new Set(a as string[] | null), new Set(b as string[] | null)];
    return 1 - one.intersection(other).size / one.union(other).size;
  }
  if (typeof a === "number" || typeof b === "number") return Math.abs(((a as number | null) ?? 0) - ((b as number | null) ?? 0)) / HIGHEST_SCORE;
  return a === b ? 0 : 1;
}

/** Scores far apart, a flag that only one sees, or choices that have nothing in common. */
const clash = (a: TraitValue | null, b: TraitValue | null): boolean =>
  difference(a, b) >= (typeof (a ?? b) === "number" ? CLASH_FROM / HIGHEST_SCORE : 1);

export interface StoredAnswer extends Judgement {
  gameId: number;
  writer: string;
}

/** Calculates the fingerprints of these games again, or of all games. Answers are only read. */
export async function settleGames(tx: Transaction, list: TraitList, gameIds: number[] | "all"): Promise<void> {
  const { version } = list;
  const only = gameIds === "all" ? tx`` : tx`and game_id = any(${gameIds}::int[])`;
  const answers = await tx<StoredAnswer[]>`
    select game_id as "gameId", writer, knows, traits, unknown from fingerprint_answers
    where version = ${version} ${only} order by id`;
  const wanted = new Map((await tx<{ game_id: number; answers_wanted: number }[]>`
    select game_id, answers_wanted from fingerprint_queue where version = ${version} ${only}`).map((row) => [row.game_id, row.answers_wanted]));
  const rows = [...Map.groupBy(answers, (answer) => answer.gameId)].flatMap(([game_id, given]) => {
    const settled = settle(list, given);
    if (!settled) return [];
    const { traits, unknown, disputed } = settled;
    const waiting = given.length < (wanted.get(game_id) ?? 1) || (disputed && given.length < 3);
    return [{ game_id, state: waiting ? "waiting" : "settled", disputed, answers: settled.answers, traits, unknown }];
  });
  await tx`delete from fingerprints where version = ${version} ${only} and game_id <> all(${rows.map((row) => row.game_id)}::int[])`;
  for (let start = 0; start < rows.length; start += BATCH) {
    await tx`
      insert into fingerprints (version, game_id, state, disputed, answers, traits, unknown, calculated_at)
      select ${version}, game_id, state, disputed, answers, traits, unknown, now()
      from jsonb_to_recordset(${tx.json(rows.slice(start, start + BATCH))}) as r(
        game_id int, state text, disputed boolean, answers smallint, traits jsonb, unknown text[])
      on conflict (version, game_id) do update set
        state = excluded.state, disputed = excluded.disputed, answers = excluded.answers,
        traits = excluded.traits, unknown = excluded.unknown, calculated_at = excluded.calculated_at
      where (fingerprints.state, fingerprints.disputed, fingerprints.answers, fingerprints.traits, fingerprints.unknown)
        is distinct from (excluded.state, excluded.disputed, excluded.answers, excluded.traits, excluded.unknown)`;
  }
}

export interface TraitDifference {
  address: string;
  /** Games in which at least one of several writers found the trait. */
  games: number;
  /** How far two writers are apart on average, from 0 to 1. */
  average: number;
  /** The share of all answers that couldn't judge it. */
  unknown: number;
  /** The game with the widest gap, and what was said about it. */
  widest: { game: string; values: (TraitValue | null)[] };
}

export interface Opinions {
  version: string;
  /** Games with several answers that count. */
  compared: number;
  disputed: { waiting: number; decided: number };
  /** The least agreed on first. */
  traits: TraitDifference[];
}

/** Settles every game again and shows where writers disagree. */
export function settleAll(sql: Database, options: { version?: string } = {}): Promise<Opinions> {
  return takeTurn(sql, async (tx) => {
    const list = await readList(tx, options.version);
    await settleGames(tx, list, "all");
    return compareAnswers(tx, list);
  });
}

async function compareAnswers(sql: Queryable, list: TraitList): Promise<Opinions> {
  const answers = await sql<(StoredAnswer & { name: string })[]>`
    select a.game_id as "gameId", g.name, a.writer, a.knows, a.traits, a.unknown
    from fingerprint_answers a join games g on g.id = a.game_id
    where a.version = ${list.version} and a.knows <> 'barely' order by a.id`;
  const several = [...Map.groupBy(answers, (answer) => answer.gameId).values()].filter((given) => given.length > 1);
  const traits = [...list.traits.values()].flatMap((trait): TraitDifference[] => {
    let games = 0;
    let sum = 0;
    let widest: (TraitDifference["widest"] & { gap: number }) | null = null;
    for (const given of several) {
      const values = valuesOf(trait, given);
      if (values.length < 2 || values.every((value) => value === null)) continue;
      const gaps = pairs(values).map(([a, b]) => (a === null && b === null ? 0 : difference(a, b)));
      const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
      games += 1;
      sum += gap;
      if (!widest || gap > widest.gap) widest = { gap, game: `${given[0]!.gameId} ${given[0]!.name}`, values };
    }
    if (!widest) return [];
    const unknown = answers.filter((answer) => answer.unknown.includes(trait.address)).length / answers.length;
    return [{ address: trait.address, games, average: sum / games, unknown, widest: { game: widest.game, values: widest.values } }];
  });
  const [disputed] = await sql<{ waiting: number; decided: number }[]>`
    select (count(*) filter (where state = 'waiting' and disputed))::int as waiting,
      (count(*) filter (where answers > 2 or (state = 'settled' and disputed)))::int as decided
    from fingerprints where version = ${list.version}`;
  return {
    version: list.version, compared: several.length, disputed: disputed!,
    traits: traits.toSorted((a, b) => b.average - a.average || b.games - a.games),
  };
}

export function pairs<T>(items: T[]): [T, T][] {
  return items.flatMap((item, index) => items.slice(index + 1).map((other): [T, T] => [item, other]));
}
