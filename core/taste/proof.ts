import type { Database } from "../db/client.ts";
import { type Feel, readFeel } from "../feel/memory.ts";
import { askNext } from "./ask.ts";
import { type Known } from "./learn.ts";
import { BLIND, KNOWN, type Player } from "./players.ts";
import { strandsOf } from "./strands.ts";
import { readShelf, type Shelf, tasteOf } from "./taste.ts";
import { wallFor } from "./wall.ts";

/** How well a way of recommending finds the loved games that were hidden from it. */
export interface Found {
  /** The share of the hidden games among the first 24 and the first 100 of all. */
  first24: number;
  first100: number;
  /** How often a hidden loved game comes before any other game. 0.5 is a coin toss and 1 is perfect. */
  order: number;
  /** How often a hidden loved game comes before a hidden one that wasn't for them. */
  overDisliked: number;
}

export interface TasteProof {
  games: number;
  players: { invented: "blind" | "known"; ways: Record<Way, Found>; each: { key: string; who: string; taste: Found; bestScored: Found }[] }[];
  /** After so many loved games, and nothing else said, for the blind players. */
  learning: { loved: number; found: Found }[];
  /** Of the kinds of games that somebody loves, how many hang among the first 24. */
  kinds: { with: number; share: number };
}

const WAYS = ["taste", "wall", "likeness", "bestKnown", "bestScored", "both"] as const;
/** What a taste is compared with. "wall" is the taste as it hangs on the page, mixed, with long shots. */
type Way = (typeof WAYS)[number];

const FOLDS = 4;
const LEARNING = [1, 3, 5, 8, 12];

interface Said {
  loved: number[];
  fine: number[];
  no: number[];
}

/** Hides a quarter of what each player said, four times, and looks where the loved games turn up. */
export async function proveTaste(sql: Database): Promise<TasteProof | null> {
  const feel = await readFeel(sql);
  if (!feel) return null;
  const shelf = await readShelf(sql, feel);
  const slugs = await sql<{ id: number; slug: string }[]>`select id, slug from games where id = any(${feel.prints.gameIds}::int[])`;
  const rowOf = new Map(slugs.map(({ id, slug }) => [slug, feel.prints.row.get(id)!]));
  const rows = (list: string) => list.split(" ").flatMap((slug) => rowOf.get(slug) ?? []);
  const said = (player: Player): Said => ({ loved: rows(player.loved), fine: rows(player.fine), no: rows(player.notForMe) });
  const measure = (players: Player[], way: Way) => players.map((player) => hideAndSeek(feel, shelf, said(player), way));
  const both = [["blind", BLIND], ["known", KNOWN]] as const;
  return {
    games: feel.prints.size,
    players: both.map(([invented, players]) => {
      const found = Object.fromEntries(WAYS.map((way) => [way, measure(players, way)])) as Record<Way, Found[]>;
      return {
        invented,
        ways: Object.fromEntries(WAYS.map((way) => [way, average(found[way])])) as Record<Way, Found>,
        each: players.map(({ key, who }, index) => ({ key, who, taste: found.taste[index]!, bestScored: found.bestScored[index]! })),
      };
    }),
    learning: LEARNING.map((loved) => ({ loved, found: average(BLIND.map((player) => learnFrom(feel, shelf, said(player), loved))) })),
    kinds: kindsShown(feel, shelf, BLIND.filter(({ tastes }) => tastes > 1).map(said)),
  };
}

function hideAndSeek(feel: Feel, shelf: Shelf, all: Said, way: Way): Found {
  return average(upTo(FOLDS).map((fold) => {
    const part = (list: number[], hidden: boolean) => list.filter((_, index) => (index % FOLDS === fold) === hidden);
    const kept: Said = { loved: part(all.loved, false), fine: part(all.fine, false), no: part(all.no, false) };
    return seek(ranking(feel, shelf, kept, way), part(all.loved, true), part(all.no, true));
  }));
}

/** With only a few loved games known, how many of the others turn up. */
function learnFrom(feel: Feel, shelf: Shelf, all: Said, count: number): Found {
  return average(upTo(FOLDS).map((start) => {
    // Spread over the list, because the players name one kind after the other.
    const step = all.loved.length / count;
    const chosen = new Set(upTo(count).map((index) => all.loved[Math.floor(start + index * step) % all.loved.length]!));
    const kept: Said = { loved: [...chosen], fine: [], no: [] };
    return seek(ranking(feel, shelf, kept, "taste"), all.loved.filter((row) => !chosen.has(row)), all.no);
  }));
}

/** All games that weren't said, the best first. */
function ranking(feel: Feel, shelf: Shelf, { loved, fine, no }: Said, way: Way): number[] {
  const known: Known[] = [...loved.map((row) => ({ row, verdict: "loved" as const })), ...fine.map((row) => ({ row, verdict: "fine" as const })), ...no.map((row) => ({ row, verdict: "no" as const }))];
  const said = new Set(known.map(({ row }) => row));
  const by = (worth: (row: number) => number) => [...shelf.popularity.keys()].filter((row) => !said.has(row)).toSorted((a, b) => worth(b) - worth(a) || a - b);
  switch (way) {
    case "taste": {
      const { value } = tasteOf(feel, shelf, known);
      return by((row) => value[row]!);
    }
    case "wall": {
      const taste = tasteOf(feel, shelf, known);
      const wall = wallFor(taste, strandsOf(taste)).map(({ row }) => row);
      const hung = new Set(wall);
      return [...wall, ...by((row) => taste.value[row]!).filter((row) => !hung.has(row))];
    }
    case "likeness": {
      const alike = loved.map((row) => feel.likeness.withAll(row));
      return by((row) => alike.reduce((sum, all) => sum + all[row]!, 0));
    }
    case "bestKnown": return by((row) => shelf.popularity[row]!);
    case "bestScored": return by((row) => shelf.quality[row]!);
    case "both": return by((row) => shelf.quality[row]! + Math.log(1 + shelf.popularity[row]!) / 2);
  }
}

function seek(order: number[], wanted: number[], unwanted: number[]): Found {
  const place = new Map(order.map((row, index) => [row, index]));
  const places = wanted.map((row) => place.get(row)!);
  const pairs = places.flatMap((at) => unwanted.map((row) => (at < place.get(row)! ? 1 : 0)));
  return {
    first24: share(places, (at) => at < 24), first100: share(places, (at) => at < 100),
    order: mean(places.map((at) => 1 - at / order.length)), overDisliked: mean(pairs),
  };
}

/** Whether both of two tastes show, and not just the one with more games. */
function kindsShown(feel: Feel, shelf: Shelf, players: Said[]): TasteProof["kinds"] {
  const shown = players.map(({ loved, fine, no }) => {
    const taste = tasteOf(feel, shelf, [...fine.map((row) => ({ row, verdict: "fine" as const })), ...no.map((row) => ({ row, verdict: "no" as const })), ...loved.map((row) => ({ row, verdict: "loved" as const }))]);
    const strands = strandsOf(taste);
    const wall = wallFor(taste, strands).slice(0, 24);
    return { found: strands.length, hang: strands.filter((_, index) => wall.filter(({ strand }) => strand === index).length >= 3).length };
  });
  return { with: mean(shown.map(({ found }) => found)), share: mean(shown.map(({ found, hang }) => (found === 0 ? 0 : hang / found))) };
}

/**
 * How many of a player's loved games come up when they are asked: they tap
 * what they love on the table, and get another game in its place.
 */
export function playTheStart(feel: Feel, shelf: Shelf, all: Said, seats: number, rounds: number): { asked: number; loved: number; kinds: number } {
  const known: Known[] = [];
  let [table, passed]: [number[], number[]] = [[], []];
  const verdictOf = (row: number) => (all.loved.includes(row) ? "loved" : all.no.includes(row) ? "no" : all.fine.includes(row) ? "fine" : null);
  let asked = 0;
  for (let round = 0; round < rounds; round += 1) {
    const next = askNext(tasteOf(feel, shelf, known), { table, passed, count: seats - table.length });
    asked += next.length;
    table = [...table, ...next];
    const answered = table.find((row) => verdictOf(row) !== null);
    if (answered === undefined) {
      passed = [...passed, ...table];
      table = [];
      continue;
    }
    known.push({ row: answered, verdict: verdictOf(answered)! });
    table = table.filter((row) => row !== answered);
  }
  const taste = tasteOf(feel, shelf, known);
  return { asked, loved: taste.loved.length, kinds: strandsOf(taste).length };
}

const upTo = (count: number): number[] => [...Array(count).keys()];
const mean = (values: number[]): number => (values.length === 0 ? 0 : values.reduce((sum, value) => sum + value, 0) / values.length);
const share = (values: number[], is: (value: number) => boolean): number => mean(values.map((value) => (is(value) ? 1 : 0)));

function average(all: Found[]): Found {
  const of = (key: keyof Found) => mean(all.map((one) => one[key]));
  return { first24: of("first24"), first100: of("first100"), order: of("order"), overDisliked: of("overDisliked") };
}
