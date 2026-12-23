import { closeness, type Known, NOT_SURE } from "./learn.ts";
import type { TasteSpace } from "./space.ts";
import type { Shelf, Taste } from "./taste.ts";

/** Somebody can only say something about a game they know, so only the best-known ones are asked about. */
const BEST_KNOWN = 450;
/** The first table has only what nearly everybody has heard of, and with every game that they saw there are more. */
const [AT_FIRST, FURTHER_EACH] = [100, 4];
/**
 * What makes a good question: that somebody probably knows the game, that it
 * is a good one, because most people begin with what they love, how much the
 * answer would tell about all other games, and how much it fits what they said
 * so far. Every other question looks around, and the rest follow what they
 * love. Those are the fun ones, and they show how sure a guess is.
 */
const LOOKS_AROUND = { known: 0.7, good: 0.35, tells: 1, fits: 0.1 };
const FOLLOWS = { known: 0.7, good: 0.2, tells: 0.4, fits: 1 };
/** Older verdicts than these hardly change which game to ask about. */
const MOST_LOOKED_AT = 80;

export interface Asking {
  /** Games that are on the table right now, and stay there. */
  table: number[];
  /** Games that somebody already saw and passed over. */
  passed: number[];
  count: number;
}

/**
 * Which games to ask about next, by row. Without any answer these are games
 * that stand for many others: a farm, a shooter, a puzzle, an empire. A game
 * says little when something like it was already answered or is on the table.
 */
export function askNext(taste: Taste, { table, passed, count }: Asking): number[] {
  const { space, shelf, fit, known } = taste;
  const famous = famousOf(space, shelf);
  const said = known.map(({ row }) => row);
  const gone = new Set([...said, ...table, ...passed]);
  const names = (rows: number[]) => rows.flatMap((row) => [...shelf.series[row]!, ...shelf.editions[row]!]);
  const seen = new Set(names([...said, ...table, ...passed]));
  const open = openQuestions(space, famous.rows, [...known.slice(-MOST_LOOKED_AT), ...table.map((row): Known => ({ row, verdict: "loved" }))]);

  const chosen: number[] = [];
  while (chosen.length < count) {
    const left = famous.rows.slice(0, AT_FIRST + FURTHER_EACH * (said.length + passed.length)).flatMap((row, index) => (gone.has(row) || names([row]).some((name) => seen.has(name)) ? [] : [{ row, index }]));
    if (left.length === 0) break;
    const mix = said.length > 0 && (said.length + chosen.length) % 2 === 0 ? FOLLOWS : LOOKS_AROUND;
    const tells = left.map(({ index }) => open.tells(index));
    const most = Math.max(...tells);
    const worth = left.map(({ row, index }, at) => mix.known * famous.renown[index]! + mix.good * famous.good[index]! + mix.tells * (most > 0 ? tells[at]! / most : 0) + mix.fits * fit.value[row]!);
    const best = left[worth.indexOf(Math.max(...worth))]!;
    chosen.push(best.row);
    gone.add(best.row);
    for (const name of names([best.row])) seen.add(name);
    open.answer(best.index);
  }
  return chosen;
}

interface Famous {
  rows: number[];
  /** From 1 for the best known of all to 0 for the last one that is asked about. */
  renown: number[];
  /** From 0 for an average score to 1 for one that hardly any game has. */
  good: number[];
}

const HARDLY_ANY = 2;

const famousOnes = new WeakMap<TasteSpace, Famous>();

function famousOf(space: TasteSpace, { popularity, quality }: Shelf): Famous {
  let famous = famousOnes.get(space);
  if (!famous) {
    const rows = [...popularity.keys()].toSorted((a, b) => popularity[b]! - popularity[a]! || a - b).slice(0, BEST_KNOWN);
    const size = rows.map((row) => Math.log(popularity[row]! + 1));
    const [most, least] = [size[0]!, size.at(-1)!];
    famousOnes.set(space, (famous = {
      rows, renown: size.map((one) => (most > least ? (one - least) / (most - least) : 1)), good: rows.map((row) => Math.min(1, Math.max(0, quality[row]! / HARDLY_ANY))),
    }));
  }
  return famous;
}

/**
 * What isn't known yet about the famous games, as a table of how much an answer
 * about one would say about another. Every answer makes the table smaller.
 */
function openQuestions(space: TasteSpace, rows: number[], answers: Known[]): { tells(index: number): number; answer(index: number): void } {
  const all = [...rows, ...answers.map(({ row }) => row)];
  const size = all.length;
  const asked = rows.length;
  const open = new Float32Array(size * size);
  for (let a = 0; a < size; a += 1) {
    for (let b = a; b < size; b += 1) open[a * size + b] = open[b * size + a] = a < asked && b < asked ? famousPair(space, rows, a, b) : closeness(space.between(all[a]!, all[b]!));
  }
  // There are far more shooters among the famous games than farms, and a farm should be asked about no less for that.
  const alone = Float32Array.from({ length: asked }, (_, a) => {
    let near = 0;
    for (let b = 0; b < asked; b += 1) near += famousPair(space, rows, a, b);
    return 1 / near;
  });
  const answer = (index: number, unsure: number) => {
    const own = open.slice(index * size, (index + 1) * size);
    const scale = 1 / (own[index]! + unsure);
    for (let a = 0; a < size; a += 1) {
      const part = own[a]! * scale;
      if (part === 0) continue;
      for (let b = 0, at = a * size; b < size; b += 1, at += 1) open[at]! -= part * own[b]!;
    }
  };
  for (const [index, { verdict }] of answers.entries()) answer(asked + index, NOT_SURE[verdict]);
  return {
    tells: (index) => {
      let sum = 0;
      for (let other = 0, at = index * size; other < asked; other += 1, at += 1) sum += alone[other]! * open[at]! ** 2;
      return sum / (open[index * size + index]! + NOT_SURE.loved);
    },
    answer: (index) => answer(index, NOT_SURE.loved),
  };
}

/** How close the famous games are to each other. It is the same for everybody. */
const pairs = new WeakMap<TasteSpace, Float32Array>();

function famousPair(space: TasteSpace, rows: number[], a: number, b: number): number {
  let all = pairs.get(space);
  if (!all) {
    all = new Float32Array(rows.length ** 2);
    for (let x = 0; x < rows.length; x += 1) for (let y = x; y < rows.length; y += 1) all[x * rows.length + y] = closeness(space.between(rows[x]!, rows[y]!));
    pairs.set(space, all);
  }
  return all[a * rows.length + b]!;
}
