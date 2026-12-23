import type { Database } from "../db/client.ts";
import type { Aspect } from "./aspects.ts";
import { BLENDS, partsOf } from "./blends.ts";
import { COMMON_SENSE } from "./common-sense.ts";
import { OFFERED_CHOICES } from "./ideas.ts";
import { type Feel, readFeel } from "./memory.ts";
import { OTHER_WORDS } from "./other-words.ts";
import { NAMED_CHOICES } from "./shared.ts";
import { TELLING_CHOICES, traitOf } from "./weights.ts";

/** How well likeness finds what it was never told. */
export interface Proof {
  /** Games with a fingerprint. */
  games: number;
  /** Games of one series, without saying that they are. A franchise is no series: Zelda and Super Smash Bros. share one and feel nothing alike. */
  series: { asked: number; first: number; amongTen: number; order: number };
  /** The games that IGDB calls similar, without those of the same series or franchise. */
  neighbours: { asked: number; order: number };
  /** Comparisons that somebody wrote down beforehand. */
  sense: { asked: number; right: number; wrong: { game: string; near: string; far: string }[] };
  /** Addresses that the code names and the list doesn't have. After a new list, these need a look. */
  lost: string[];
}

/**
 * Checks likeness against three things that it doesn't know. `order` is how
 * often a game that belongs is placed before one that doesn't, picked at
 * random: 0.5 is a coin toss and 1 is perfect. It doesn't depend on how many
 * games there are.
 */
export async function proveLikeness(sql: Database): Promise<Proof | null> {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const { prints } = feel;
  const facts = await sql<{ id: number; igdb: number; slug: string; name: string; series: string[]; franchises: string[]; neighbours: number[] }[]>`
    select g.id, g.igdb_id as igdb, c.slug, c.name, g.similar_igdb_ids as neighbours,
      array(select 's' || unnest(g.series_ids)) as series, array(select 'f' || unnest(g.franchise_ids)) as franchises
    from games g join catalog c on c.game_id = g.id where g.id = any(${prints.gameIds}::int[])`;
  const rowOf = new Map(facts.map((fact) => [fact.igdb, prints.row.get(fact.id)!]));
  const members = new Map<string, number[]>();
  for (const { id, series, franchises } of facts) {
    for (const name of [...series, ...franchises]) members.set(name, [...(members.get(name) ?? []), prints.row.get(id)!]);
  }
  const series: { best: number; order: number }[] = [];
  const neighbours: number[] = [];
  for (const fact of facts) {
    const row = prints.row.get(fact.id)!;
    const others = (names: string[]) => new Set(names.flatMap((name) => members.get(name)!).filter((other) => other !== row));
    const same = others(fact.series);
    const related = others([...fact.series, ...fact.franchises]);
    const near = new Set(fact.neighbours.flatMap((igdb) => rowOf.get(igdb) ?? []).filter((other) => other !== row && !related.has(other)));
    if (same.size + near.size === 0) continue;
    const all = feel.likeness.withAll(row);
    if (same.size > 0) series.push(placeOf(all, row, same));
    if (near.size > 0) neighbours.push(placeOf(all, row, near).order);
  }
  return {
    games: prints.size,
    series: {
      asked: series.length, first: share(series, ({ best }) => best === 1), amongTen: share(series, ({ best }) => best <= 10),
      order: average(series.map(({ order }) => order)),
    },
    neighbours: { asked: neighbours.length, order: average(neighbours) },
    sense: compareSense(feel, new Map(facts.map(({ slug, id, name }) => [slug, { row: prints.row.get(id)!, name }]))),
    lost: findLost(prints.aspects),
  };
}

function compareSense({ likeness }: Feel, games: Map<string, { row: number; name: string }>): Proof["sense"] {
  const wrong: Proof["sense"]["wrong"] = [];
  let asked = 0;
  for (const [slug, near, far] of COMMON_SENSE) {
    const game = games.get(slug);
    if (!game) continue;
    const known = (slugs: string) => slugs.split(" ").flatMap((one) => games.get(one) ?? []);
    for (const one of known(near)) {
      for (const other of known(far)) {
        asked += 1;
        if (likeness.between(game.row, one.row) <= likeness.between(game.row, other.row)) wrong.push({ game: game.name, near: one.name, far: other.name });
      }
    }
  }
  return { asked, right: asked === 0 ? 0 : 1 - wrong.length / asked, wrong };
}

function findLost(aspects: Aspect[]): string[] {
  const known = new Set(aspects.flatMap(({ address }) => [address, traitOf(address)]));
  const named = [...BLENDS.flatMap((blend) => partsOf(blend).map(({ address }) => address)), ...Object.keys(OTHER_WORDS), ...TELLING_CHOICES, ...NAMED_CHOICES, ...OFFERED_CHOICES];
  return [...new Set(named)].filter((address) => !known.has(address)).toSorted();
}

/** The place of the best of the wanted games, and how often a wanted one comes before one that isn't. */
function placeOf(all: Float32Array, own: number, wanted: Set<number>): { best: number; order: number } {
  const limits = [...wanted].map((row) => all[row]!).toSorted((a, b) => b - a);
  const before = limits.map(() => 0);
  for (let row = 0; row < all.length; row += 1) {
    // Most games are less alike than any wanted one, so this ends early.
    for (let at = limits.length - 1; at >= 0 && all[row]! >= limits[at]!; at -= 1) if (row !== own && !wanted.has(row)) before[at]! += 1;
  }
  const others = all.length - 1 - wanted.size;
  return { best: before[0]! + 1, order: others === 0 ? 1 : 1 - before.reduce((sum, count) => sum + count, 0) / (wanted.size * others) };
}

const share = <T>(items: T[], is: (item: T) => boolean): number => (items.length === 0 ? 0 : items.filter(is).length / items.length);
const average = (values: number[]): number => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
