import type { Feel } from "../feel/memory.ts";
import type { Arrows } from "./arrows.ts";
import { chance } from "./chance.ts";
import { PLACE_NAMES } from "./names.ts";

/** Parts of the planet with a name, on three levels: from far away one reads the first, and up close the last. */
export interface Region {
  level: number;
  name: string;
  /** The address of the trait that gave the name. */
  trait: string;
  /** Where the name stands. */
  at: [x: number, y: number, z: number];
}

/** `most` parts on a large planet, and no more than one for `games` of them. The less `near` counts, the more a part goes by what its games are like. */
const LEVELS = [
  { most: 40, games: 60, near: 1.9 },
  { most: 110, games: 36, near: 2.4 },
  { most: 260, games: 18, near: 3.2 },
];
const LIKENESS_COUNTS = 0.55;
const ROUNDS = 14;
/** Below this nothing sets a part apart, and it gets no name. */
const TELLING = 0.12;
/** A kind of game tells more than one of its looks. */
const OTHERS_COUNT = 0.93;
const breathe = () => new Promise(setImmediate);

interface Named {
  address: string;
  name: string;
  counts: number;
  /** From 0 to 1, by game. */
  has: Float32Array;
}

/** `rows` are the rows of the games among the fingerprints, and `at` their directions. */
export async function nameRegions(feel: Feel, rows: number[], arrows: Arrows, at: Float64Array): Promise<Region[]> {
  const traits = traitsOf(feel, rows);
  const regions: Region[] = [];
  const used = new Set<string>();
  for (const [level, { most, games, near }] of LEVELS.entries()) {
    const parts = Math.min(most, Math.floor(rows.length / games));
    if (parts === 0) continue;
    const parted = await part(parts, arrows, at, near);
    const wishes = parted.flatMap((members, index) => scoresOf(members, traits).map((score, trait) => ({ index, trait, score })));
    const done = new Set<number>();
    // The clearest case comes first, so each name stands once, where it fits best.
    for (const { index, trait, score } of wishes.toSorted((a, b) => b.score - a.score)) {
      if (score < TELLING) break;
      const { name, address } = traits[trait]!;
      if (done.has(index) || used.has(name)) continue;
      done.add(index);
      used.add(name);
      regions.push({ level, name, trait: address, at: middleOf(parted[index]!, at) });
    }
  }
  return regions;
}

function traitsOf({ prints }: Feel, rows: number[]): Named[] {
  return [...PLACE_NAMES].flatMap(([address, name]) => {
    const column = prints.column.get(address);
    if (column === undefined) return [];
    const isScore = prints.aspects[column]!.kind === "score";
    const has = Float32Array.from(rows, (row) => {
      const value = (prints.value(row, column) ?? 0) / 10;
      // A little of a feeling is in every game.
      return isScore ? Math.max(0, value * 2 - 1) : value;
    });
    return [{ address, name, counts: address.startsWith("kind.") ? 1 : OTHERS_COUNT, has }];
  });
}

/** What many have here and few elsewhere. */
function scoresOf(members: number[], traits: Named[]): number[] {
  return traits.map(({ has, counts }) => {
    const here = members.reduce((sum, game) => sum + has[game]!, 0) / members.length;
    return here ** 0.9 * Math.log((here + 0.01) / (usual(has) + 0.01)) * counts;
  });
}

const usuals = new WeakMap<Float32Array, number>();
function usual(has: Float32Array): number {
  const known = usuals.get(has) ?? has.reduce((sum, value) => sum + value, 0) / has.length;
  usuals.set(has, known);
  return known;
}

/** Parts of games that lie together and are like each other (k-means). */
async function part(parts: number, { width, values, count }: Arrows, at: Float64Array, near: number): Promise<number[][]> {
  const size = width + 3;
  const points = new Float32Array(count * size);
  for (let game = 0; game < count; game += 1) {
    for (let k = 0; k < 3; k += 1) points[game * size + k] = at[game * 3 + k]! * near;
    for (let k = 0; k < width; k += 1) points[game * size + 3 + k] = values[game * width + k]! * LIKENESS_COUNTS;
  }
  const middles = beginnings(parts, points, size, count);
  const own = new Int32Array(count);
  for (let round = 0; round < ROUNDS; round += 1) {
    for (let game = 0; game < count; game += 1) {
      if (game % 2_000 === 0) await breathe();
      let least = Infinity;
      for (let index = 0; index < parts; index += 1) {
        const distance = squareBetween([points, game * size], [middles, index * size], size, least);
        if (distance < least) [least, own[game]] = [distance, index];
      }
    }
    const many = new Uint32Array(parts);
    const sums = new Float64Array(parts * size);
    for (let game = 0; game < count; game += 1) {
      many[own[game]!]! += 1;
      for (let k = 0; k < size; k += 1) sums[own[game]! * size + k]! += points[game * size + k]!;
    }
    for (let index = 0; index < parts; index += 1) if (many[index]! > 0) for (let k = 0; k < size; k += 1) middles[index * size + k] = sums[index * size + k]! / many[index]!;
  }
  const members = Array.from({ length: parts }, (): number[] => []);
  for (const [game, index] of own.entries()) members[index]!.push(game);
  return members.filter((games) => games.length > 0);
}

/** Games far from each other are good to begin with. */
function beginnings(parts: number, points: Float32Array, size: number, count: number): Float32Array {
  const next = chance(5);
  const middles = new Float32Array(parts * size);
  const away = new Float64Array(count).fill(Infinity);
  let chosen = Math.floor(next() * count);
  for (let index = 0; index < parts; index += 1) {
    middles.set(points.subarray(chosen * size, (chosen + 1) * size), index * size);
    let all = 0;
    for (let game = 0; game < count; game += 1) all += away[game] = Math.min(away[game]!, squareBetween([points, game * size], [middles, index * size], size));
    let left = next() * all;
    for (chosen = 0; chosen < count - 1 && left > away[chosen]!; chosen += 1) left -= away[chosen]!;
  }
  return middles;
}

/** Between a row of one table and a row of another. Stops once it is further than `enough`. */
function squareBetween([a, i]: [Float32Array, number], [b, j]: [Float32Array, number], size: number, enough = Infinity): number {
  let sum = 0;
  for (let k = 0; k < size && sum < enough; k += 1) sum += (a[i + k]! - b[j + k]!) ** 2;
  return sum;
}

/** Where most of them lie, which is not in the middle when they go round something else. */
function middleOf(members: number[], at: Float64Array): Region["at"] {
  let best = { game: members[0]!, near: -1 };
  for (const game of members) {
    let near = 0;
    for (const other of members) near += Math.exp((dot(at, game, other) - 1) * 60);
    if (near > best.near) best = { game, near };
  }
  return [at[best.game * 3]!, at[best.game * 3 + 1]!, at[best.game * 3 + 2]!];
}

const dot = (at: Float64Array, a: number, b: number) => at[a * 3]! * at[b * 3]! + at[a * 3 + 1]! * at[b * 3 + 1]! + at[a * 3 + 2]! * at[b * 3 + 2]!;

/** What a region looks for in a game that wants to belong to it. */
export interface Place {
  level: number;
  at: ArrayLike<number>;
  trait: string;
}

/** For each region how far from where its name stands one still says that a game is there, and how far for one that has no other. */
const REACH = [0.55, 0.36, 0.24];
const FURTHER = 1.8;
const HAS_IT = 0.6;
/** What a game only has less of, or what is no kind of game, counts as if it were so much further away: GTA V has motorbikes, and nobody looks for it there. */
const [LESS_OF_IT, NO_KIND] = [1.3, 0.45];

/**
 * The region that a game says it lies in: the smallest one nearby whose trait
 * it has itself, and more of than of others. Otherwise somebody would read
 * "Karts" beside a game without any.
 */
export function regionOf(feel: Feel, row: number, at: ArrayLike<number>, regions: Place[]): number | null {
  let best: { index: number; away: number } | null = null;
  for (const [index, { level, trait, at: name }] of regions.entries()) {
    const column = feel.prints.column.get(trait);
    const value = column === undefined ? 0 : (feel.prints.value(row, column) ?? 0) / 10;
    if (value < HAS_IT) continue;
    const reached = Math.acos(Math.min(1, Math.max(-1, at[0]! * name[0]! + at[1]! * name[1]! + at[2]! * name[2]!))) / REACH[level]!;
    if (reached > FURTHER) continue;
    // One level closer is worth as much as a region half as far away.
    const away = reached - level * 0.25 + (1 - value) * LESS_OF_IT + (trait.startsWith("kind.") ? 0 : NO_KIND) + (reached > 1 ? FURTHER * 2 : 0);
    if (!best || away < best.away) best = { index, away };
  }
  return best?.index ?? null;
}
