import type { Queryable } from "../db/client.ts";
import type { TraitList } from "./definition.ts";
import { difference, pairs, type StoredAnswer } from "./settle.ts";

/** Only a writer's latest answers count, so a warning shows soon and goes away again. */
export const LATEST = 40;
/** Fewer answers say nothing about a writer. */
const ENOUGH_ANSWERS = 8;
const ENOUGH_SCORES = 40;
/**
 * Two answers this much alike are nearly the same. In trials, different games
 * came to 0.7 at most. A sequel can come closer, so a few of them are normal.
 */
const NEARLY_SAME = 0.85;
const MOSTLY_SAME = 0.25;
const ONE_NUMBER = 0.5;
const OFTEN_BARELY = 0.25;
const FAR_FROM_OTHERS = 1.5;
/** Choices for each answer that aren't in the list. In trials it was 0.3 at most. */
const MANY_INVENTED = 1;
const SHARED_GAMES = 500;

export interface NamedAnswer extends StoredAnswer {
  game: string;
  /** How many of its choices are not in the list. */
  invented: number;
}

export interface Warning {
  writer: string;
  reason: string;
}

/**
 * Looks for signs that nobody thought about the game: in the latest answers of
 * every writer, and in the answers about games that several writers judged.
 */
export function findCareless(list: TraitList, latest: NamedAnswer[], shared: NamedAnswer[] = []): Warning[] {
  const byWriter = [...Map.groupBy(latest, (answer) => answer.writer)].filter(([, own]) => own.length >= ENOUGH_ANSWERS);
  const gaps = gapsToOthers(list, shared);
  return byWriter.flatMap(([writer, all]) => {
    const others = byWriter.filter(([other]) => other !== writer).flatMap(([, theirs]) => theirs);
    const own = all.filter((answer) => answer.knows !== "barely");
    const reasons: string[] = [];

    const twins = pairs(own).filter(([a, b]) => likeness(a, b) >= NEARLY_SAME);
    const same = new Set(twins.flat()).size;
    if (same >= Math.max(2, own.length * MOSTLY_SAME)) {
      reasons.push(`${same} of the last ${own.length} answers are nearly the same as another one, such as ${twins[0]!.map((answer) => answer.game).join(" and ")}.`);
    }

    const scores = own.flatMap((answer) => Object.values(answer.traits).filter((value) => typeof value === "number"));
    const [number, uses] = [...Map.groupBy(scores, (score) => score)].map(([score, all_]) => [score, all_.length] as const).toSorted((a, b) => b[1] - a[1])[0] ?? [0, 0];
    if (scores.length >= ENOUGH_SCORES && uses >= scores.length * ONE_NUMBER) reasons.push(`${percent(uses / scores.length)} of the scores are a ${number}.`);

    const filled = median(own.map(size));
    const usual = median(others.filter((answer) => answer.knows !== "barely").map(size));
    if (own.length > 0 && filled < usual / 2) reasons.push(`An answer fills in ${filled} traits, and those of the others ${usual}.`);

    const barely = 1 - own.length / all.length;
    const usually = others.filter((answer) => answer.knows === "barely").length / Math.max(others.length, 1);
    if (barely >= OFTEN_BARELY && barely >= usually * 2) reasons.push(`${percent(barely)} of the games are barely known, and ${percent(usually)} of those of the others.`);

    const invented = average(all.map((answer) => answer.invented));
    if (invented >= MANY_INVENTED) reasons.push(`An answer names ${invented.toFixed(1)} choices on average that are not in the list.`);

    const gap = gaps.get(writer);
    const elsewhere = [...gaps].filter(([other]) => other !== writer).flatMap(([, theirs]) => theirs);
    if (gap && gap.length >= ENOUGH_ANSWERS && elsewhere.length > 0 && average(gap) >= average(elsewhere) * FAR_FROM_OTHERS) {
      reasons.push(`On games that others judged too, the answers are ${(average(gap) / average(elsewhere)).toFixed(1)} times as far off as usual.`);
    }
    return reasons.map((reason) => ({ writer, reason }));
  });
}

const size = (answer: StoredAnswer) => Object.keys(answer.traits).length;
const percent = (share: number) => `${Math.round(share * 100)}%`;
const average = (values: number[]) => values.reduce((sum, value) => sum + value, 0) / values.length;

function median(values: number[]): number {
  return values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
}

/** What two answers share of everything that is in them, from 0 to 1. */
function likeness(a: StoredAnswer, b: StoredAnswer): number {
  let apart = 0;
  let whole = 0;
  for (const address of new Set([...Object.keys(a.traits), ...Object.keys(b.traits)])) {
    const [one, other] = [a.traits[address] ?? null, b.traits[address] ?? null];
    apart += difference(one, other);
    // A low score is worth less than a high one, or two answers with nothing but low scores would look alike.
    whole += typeof (one ?? other) === "number" ? Math.max(difference(one, null), difference(other, null)) : 1;
  }
  return whole === 0 ? 1 : 1 - apart / whole;
}

/** For each writer, how far each answer is from every other answer about the same game. */
function gapsToOthers(list: TraitList, answers: NamedAnswer[]): Map<string, number[]> {
  const gaps = new Map<string, number[]>();
  for (const given of Map.groupBy(answers.filter((answer) => answer.knows !== "barely"), (answer) => answer.gameId).values()) {
    for (const [a, b] of pairs(given)) {
      const judged = [...list.traits.keys()].filter((address) => !a.unknown.includes(address) && !b.unknown.includes(address));
      const gap = 1 - likeness({ ...a, traits: pick(a.traits, judged) }, { ...b, traits: pick(b.traits, judged) });
      for (const { writer } of [a, b]) gaps.set(writer, [...(gaps.get(writer) ?? []), gap]);
    }
  }
  return gaps;
}

function pick<T>(values: Record<string, T>, keys: string[]): Record<string, T> {
  return Object.fromEntries(keys.flatMap((key) => (key in values ? [[key, values[key]!]] : [])));
}

export async function readWarnings(sql: Queryable, list: TraitList): Promise<Warning[]> {
  const { version } = list;
  const latest = await sql<NamedAnswer[]>`
    select l.game_id as "gameId", l.game_id || ' ' || g.name as game, l.writer, l.knows, l.traits, l.unknown,
      (select coalesce(sum(jsonb_array_length(words)), 0)::int from jsonb_each(l.left_out) o(address, words)) as invented
    from (select distinct writer from fingerprint_answers where version = ${version}) w
    cross join lateral (
      select * from fingerprint_answers a where a.version = ${version} and a.writer = w.writer order by a.id desc limit ${LATEST}
    ) l join games g on g.id = l.game_id
    order by l.writer, l.id`;
  const shared = await sql<NamedAnswer[]>`
    select a.game_id as "gameId", '' as game, a.writer, a.knows, a.traits, a.unknown, 0 as invented
    from fingerprint_answers a join (
      select game_id from fingerprint_answers where version = ${version}
      group by game_id having count(*) > 1 order by max(id) desc limit ${SHARED_GAMES}
    ) judged_twice using (game_id)
    where a.version = ${version} order by a.id`;
  return findCareless(list, latest, shared);
}
