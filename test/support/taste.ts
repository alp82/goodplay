import { countAspects } from "../../core/feel/commonness.ts";
import { Fingerprints } from "../../core/feel/fingerprints.ts";
import { Likeness } from "../../core/feel/likeness.ts";
import type { Feel } from "../../core/feel/memory.ts";
import type { Known } from "../../core/taste/learn.ts";
import { type Shelf, tasteOf } from "../../core/taste/taste.ts";
import type { Leaning, Verdict } from "../../core/taste/verdicts.ts";
import { feelList, KINDS } from "./feel.ts";

export type Kind = keyof typeof KINDS;
const NAMES = Object.keys(KINDS) as Kind[];
export const OF_A_KIND = 12;

/** The row of the nth game of a kind. */
export const rowOf = (kind: Kind, nth: number) => NAMES.indexOf(kind) * OF_A_KIND + nth;
export const rowsOf = (kind: Kind, from: number, count: number) => Array.from({ length: count }, (_, index) => rowOf(kind, from + index));
export const kindOf = (row: number): Kind => NAMES[Math.floor(row / OF_A_KIND)]!;

/** Twelve games of each kind, or only the first so many of all. Those of one kind are much alike, and no two are the same. */
export async function makeFeel(count = NAMES.length * OF_A_KIND): Promise<Feel> {
  const games = NAMES.flatMap((kind, at) => Array.from({ length: OF_A_KIND }, (_, nth) => ({
    gameId: 1000 * (at + 1) + nth, unknown: [],
    traits: Object.fromEntries(Object.entries(KINDS[kind]).map(([address, value], index) => [address, typeof value === "number" ? Math.min(10, Math.max(1, value + ((nth * 5 + index * 7) % 3) - 1)) : value])),
  })));
  const prints = new Fingerprints(feelList(), games.slice(0, count));
  const common = await countAspects(prints);
  return { prints, common, likeness: await Likeness.of(prints, common) };
}

/** What the catalog would know about them. All are as good as each other and from the same year, unless a test says otherwise. */
export function makeShelf({ prints }: Feel, change: (shelf: Shelf) => void = () => {}): Shelf {
  const { size, gameIds } = prints;
  const shelf: Shelf = {
    // The first of a kind is the best known one.
    popularity: Float64Array.from({ length: size }, (_, row) => 1000 - 50 * (row % OF_A_KIND)),
    quality: new Float64Array(size), years: new Int16Array(size).fill(2015),
    series: gameIds.map(() => []), editions: gameIds.map((id) => [`first ${id}`]),
  };
  change(shelf);
  return shelf;
}

type Said = Partial<Record<Verdict, number[]>>;

/** A taste from what was said, by row, and from corrected traits, by their address. */
export function tasteFor(feel: Feel, shelf: Shelf, said: Said, corrected: Record<string, Leaning> = {}) {
  const known = (Object.entries(said) as [Verdict, number[]][]).flatMap(([verdict, rows]) => rows.map((row): Known => ({ row, verdict })));
  return tasteOf(feel, shelf, known, new Map(Object.entries(corrected).map(([address, leaning]) => [feel.prints.column.get(address)!, leaning])));
}
