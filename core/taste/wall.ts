import type { Level } from "./match.ts";
import { ENOUGH_LOVED } from "./verdicts.ts";
import type { Strand } from "./strands.ts";
import type { Taste } from "./taste.ts";

/** One place on somebody's wall. */
export interface Place {
  row: number;
  /** The kind of games it stands for, by its number. Null when it stands for none in particular. */
  strand: number | null;
  /** Unlike anything they named, and still it could be for them. */
  longShot: boolean;
}

const MOST_PLACES = 240;
/** So many games of one series hang on a wall. */
const PER_SERIES = 2;
/** Every so many places comes a long shot, and the first of them early enough to be seen. */
const [FIRST_SHOT, SHOT_EVERY] = [6, 9];
const MOST_SHOTS = 10;
/** A long shot is less than so much alike with every game that somebody named. */
const UNLIKE = 0.25;
/** Something they said still speaks for it. It fits better than most games, and is a good deal better than the average one. */
const SHOT_PULL = 0.12;
const SHOT_FITS = 0.75;
const SHOT_QUALITY = 0.4;
/** What it counts for a long shot that hardly anybody knows it: nobody needs a hint at the most famous games. */
const LITTLE_KNOWN = 0.08;
/** A kind of games gets its turn as long as its next game fits at least so much as well as the best that is left. */
const KEEPS_UP = 0.6;

/**
 * The games that fit somebody, the best first. Each kind of games that they
 * love gets its share, so that four farms and twelve horror games don't end in
 * a wall full of horror. Where the loved games have nothing in common, each of
 * them gets one. In between hang a few long shots.
 */
export function wallFor(taste: Taste, found: Strand[], allowed: (row: number) => boolean = () => true, most = MOST_PLACES): Place[] {
  const { value, known, loved, shelf } = taste;
  const strands: Strand[] = found.length > 0 ? found : loved.map((row) => ({ rows: [row], traits: [] }));
  // A remake of a game they played isn't news either.
  const said = new Set([...known.map(({ row }) => row), ...taste.played]);
  const played = new Set([...said].flatMap((row) => shelf.editions[row]!));
  const best = [...value.keys()]
    .filter((row) => !said.has(row) && !shelf.editions[row]!.some((name) => played.has(name)) && allowed(row))
    .toSorted((a, b) => value[b]! - value[a]! || a - b);
  const shots = longShots(taste, best);
  const isShot = new Set(shots);
  const lines = strands.map(() => [] as number[]);
  const others: number[] = [];
  for (const row of best) if (!isShot.has(row)) (lines[strandOf(taste, strands, row) ?? -1] ?? others).push(row);

  // A kind with four times the games gets twice the places.
  const shares = strands.map(({ rows }) => Math.sqrt(rows.length));
  const given = strands.map(() => 0);
  const counts = new Map<string, number>();
  const isFull = (row: number) => shelf.series[row]!.some((name) => (counts.get(name) ?? 0) >= PER_SERIES) || shelf.editions[row]!.some((name) => counts.has(name));
  const next = (line: number[]) => {
    while (line.length > 0 && isFull(line[0]!)) line.shift();
    return line[0];
  };
  const places: Place[] = [];
  const hang = (line: number[], strand: number | null, longShot = false) => {
    const row = line.shift()!;
    for (const name of [...shelf.series[row]!, ...shelf.editions[row]!]) counts.set(name, (counts.get(name) ?? 0) + 1);
    places.push({ row, strand: found.length > 0 ? strand : null, longShot });
  };
  while (places.length < most) {
    if (places.length >= FIRST_SHOT && (places.length - FIRST_SHOT) % SHOT_EVERY === 0 && next(shots) !== undefined) {
      hang(shots, null, true);
      continue;
    }
    const heads = lines.flatMap((line, strand) => (next(line) === undefined ? [] : [{ line, strand: strand as number | null, value: value[line[0]!]!, due: (given[strand]! + 1) / shares[strand]! }]));
    if (next(others) !== undefined) heads.push({ line: others, strand: null, value: value[others[0]!]!, due: Infinity });
    if (heads.length === 0) break;
    const top = Math.max(...heads.map((head) => head.value));
    const [turn] = heads.filter((head) => head.value === top || (head.due < Infinity && head.value >= KEEPS_UP * top)).toSorted((a, b) => a.due - b.due || b.value - a.value);
    if (turn!.strand !== null) given[turn!.strand]! += 1;
    hang(turn!.line, turn!.strand);
  }
  return places;
}

/** The kind of games that speaks the most for this one. */
export function strandOf({ space }: Taste, strands: Strand[], row: number): number | null {
  let best: { strand: number | null; alike: number } = { strand: null, alike: 0 };
  for (const [strand, { rows }] of strands.entries()) {
    // Every game there is comes by here, so the two nearest are found without sorting.
    let [first, second] = [-Infinity, -Infinity];
    for (const one of rows) {
      const alike = space.between(one, row);
      if (alike > first) [first, second] = [alike, first];
      else if (alike > second) second = alike;
    }
    const alike = rows.length > 1 ? (first + second) / 2 : first;
    if (alike > best.alike) best = { strand, alike };
  }
  return best.strand;
}

/** What somebody would never have looked for: unlike all that they named, good, not on every list, and still with a lot of what they love. */
function longShots({ space, known, value, fit, shelf }: Taste, best: number[]): number[] {
  if (known.length === 0) return [];
  const farFromAll = (row: number) => known.every((one) => space.between(one.row, row) < UNLIKE);
  const worth = (row: number) => value[row]! - LITTLE_KNOWN * Math.log(shelf.popularity[row]! + 1);
  return best
    .slice(0, Math.ceil(best.length * (1 - SHOT_FITS)))
    .filter((row) => fit.value[row]! >= SHOT_PULL && shelf.quality[row]! >= SHOT_QUALITY && farFromAll(row))
    .toSorted((a, b) => worth(b) - worth(a))
    .slice(0, MOST_SHOTS);
}

const MOST_ON_A_WALL = 144;
/** So many games that fit hang for each that is a surprise. */
const SURE_FOR_A_SURPRISE = 5;

/** The order on the page, with the uncertain games below the others. */
export function visiblePlaces(loved: number, places: Place[], levelAt: (row: number) => Level | null) {
  if (loved < ENOUGH_LOVED) return [];
  const visible: { row: number; longShot: boolean; unsure: boolean }[] = [];
  let [sure, surprises] = [0, 0];
  for (const place of places.slice(0, MOST_ON_A_WALL)) {
    const level = levelAt(place.row);
    // Among games that all could go either way, one that is unlike the others is no surprise.
    const longShot = place.longShot && sure >= (surprises + 1) * SURE_FOR_A_SURPRISE;
    const unsure = !longShot && (level === "open" || level === "unknown");
    if (longShot) surprises += 1;
    else if (!unsure && level !== "hardly") sure += 1;
    if (longShot || level !== "hardly") visible.push({ row: place.row, longShot, unsure });
  }
  return visible.sort((a, b) => Number(a.unsure) - Number(b.unsure));
}
