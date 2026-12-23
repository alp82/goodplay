import { BLEND_GROUP } from "../feel/blends.ts";
import { pickTelling } from "../feel/correlation.ts";
import type { Fingerprints } from "../feel/fingerprints.ts";
import type { TasteSpace } from "./space.ts";
import type { Taste } from "./taste.ts";

/**
 * One kind of game that somebody loves. Who loves cozy farms and horror has
 * two, and nothing is ever worked out from the middle between them.
 */
export interface Strand {
  /** The loved games, the most typical first. */
  rows: number[];
  /** What these games have more of than others, by column, the most telling first. */
  traits: number[];
}

/** Two groups of games become one while they are at least so much alike, from -1 to 1. */
const TOGETHER = 0.06;
const MOST_STRANDS = 4;
const MOST_TRAITS = 7;
/** More loved games than these would only make the same strands, slower. */
const MOST_SORTED = 120;
/** From here on a game has a good deal of something, from 0 to 10. */
const PLENTY = 6;
/** More than this share of the games has it, or it is one game's and not the strand's. */
const SHARED = 0.5;

/** The kinds of games among the loved ones, the biggest first. Those that go with nothing are in none. */
export function strandsOf({ feel, space, loved, leanings }: Taste): Strand[] {
  const groups = groupsOf(space, loved.slice(-MOST_SORTED)).filter(({ length }) => length > 1);
  const corrected = [...leanings].flatMap(([column, leaning]) => (leaning === "for" ? [] : [column]));
  return groups.toSorted((a, b) => b.length - a.length).slice(0, MOST_STRANDS).map((group) => {
    const rows = group.toSorted((a, b) => typical(space, group, b) - typical(space, group, a));
    return { rows, traits: traitsOf(feel, rows, corrected) };
  });
}

/** Puts the two groups together that are most alike, again and again, until no two are. */
function groupsOf(space: TasteSpace, rows: number[]): number[][] {
  let groups = rows.map((row) => [row]);
  const alike = rows.map((row) => rows.map((other) => space.between(row, other)));
  let between = alike.map((line) => [...line]);
  while (groups.length > 1) {
    let best = { a: 0, b: 1, alike: -Infinity };
    for (let a = 0; a < groups.length; a += 1) {
      for (let b = a + 1; b < groups.length; b += 1) if (between[a]![b]! > best.alike) best = { a, b, alike: between[a]![b]! };
    }
    if (best.alike < TOGETHER) break;
    const { a, b } = best;
    const [sizeA, sizeB] = [groups[a]!.length, groups[b]!.length];
    const joined = between[a]!.map((one, index) => (one * sizeA + between[b]![index]! * sizeB) / (sizeA + sizeB));
    for (let index = 0; index < groups.length; index += 1) between[a]![index] = between[index]![a] = joined[index]!;
    groups[a] = [...groups[a]!, ...groups[b]!];
    groups = groups.filter((_, index) => index !== b);
    between = between.filter((_, index) => index !== b).map((line) => line.filter((_, index) => index !== b));
  }
  return groups;
}

/**
 * Where a word stands that somebody had a say about: with the kind of game that
 * has the most of it, or with the games that weren't for them. So a word that
 * was taken out is still there to be put back.
 */
export function placesOf({ feel: { prints }, no }: Taste, strands: Strand[], columns: number[]): { kinds: number[][]; against: number[] } {
  const places: { kinds: number[][]; against: number[] } = { kinds: strands.map(() => []), against: [] };
  const much = (rows: number[], column: number) => rows.reduce((sum, row) => sum + (prints.value(row, column) ?? 0), 0) / Math.max(1, rows.length);
  const groups = [...strands.map(({ rows }) => rows), no];
  for (const column of columns) {
    const shares = groups.map((rows) => much(rows, column));
    const best = shares.indexOf(Math.max(...shares));
    (places.kinds[best] ?? places.against).push(column);
  }
  return places;
}

const typical = (space: TasteSpace, group: number[], row: number) => group.reduce((sum, other) => sum + (other === row ? 0 : space.between(row, other)), 0);

function traitsOf({ prints, likeness }: Taste["feel"], rows: number[], without: number[]): number[] {
  const candidates = prints.aspects.flatMap(({ kind }, column) => {
    if (kind !== "score" || without.includes(column)) return [];
    const share = rows.filter((row) => (prints.value(row, column) ?? 0) >= PLENTY).length / rows.length;
    if (share <= SHARED) return [];
    const out = rows.reduce((sum, row) => sum + likeness.standsOut(row, column), 0) / rows.length;
    return out > 0 ? [{ column, weight: out * share }] : [];
  });
  return pickTelling(prints, candidates, { count: MOST_TRAITS, perGroup: 3 }).map(({ column }) => column);
}

/** So many games that weren't for somebody have it, before anybody says that it puts them off. */
const LEAST_AGAINST = 2;
const SHARED_AGAINST = 0.4;
/** Of the games that they loved or at least liked well enough, at most this share has it. */
const AMONG_LIKED = 0.12;
const MOST_AGAINST = 5;

/** Horses, snow and robots are what a game shows. Nobody stops playing because of them, unless they say so. */
export const canPutOff = ({ aspects }: Fingerprints, column: number): boolean => aspects[column]!.kind === "score" && aspects[column]!.group.key !== BLEND_GROUP.key;

/** What seems to put somebody off: common among the games that weren't for them and rare among those they liked. */
export function againstOf({ feel: { prints, likeness }, known, no, leanings }: Taste): number[] {
  const liked = known.filter(({ verdict }) => verdict !== "no").map(({ row }) => row);
  if (liked.length < LEAST_AGAINST) return [];
  const having = (rows: number[], column: number) => rows.filter((row) => (prints.value(row, column) ?? 0) >= PLENTY).length;
  const mean = (rows: number[], column: number) => rows.reduce((sum, row) => sum + likeness.standsOut(row, column), 0) / rows.length;
  const candidates = prints.aspects.flatMap((_, column) => {
    if (!canPutOff(prints, column) || leanings.has(column)) return [];
    const against = having(no, column);
    if (against < LEAST_AGAINST || against / no.length < SHARED_AGAINST || having(liked, column) / liked.length > AMONG_LIKED) return [];
    const weight = mean(no, column) - mean(liked, column);
    return weight > 0 ? [{ column, weight: (weight * against) / no.length }] : [];
  });
  return pickTelling(prints, candidates, { count: MOST_AGAINST, perGroup: 2 }).map(({ column }) => column);
}
