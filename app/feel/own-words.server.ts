import type { Database } from "../../core/db/client.ts";
import { pickTelling } from "../../core/feel/correlation.ts";
import { type Fingerprints, FULL, UNKNOWN } from "../../core/feel/fingerprints.ts";
import { type Feel, readFeel } from "../../core/feel/memory.ts";
import { type Area, AREAS, areaOf } from "./areas.ts";
import { judgedAs } from "./judged.server.ts";
import { WORDS } from "./words.ts";

/** A word for something that a game has. */
export interface OwnWord {
  /** The address of the aspect, such as `feel.tension`. */
  key: string;
  text: string;
  /** Null for a list whose groups have no areas, such as the one of the demo. */
  area: Area | null;
}

const MOST = 6;
const CLEARLY_THERE = 6;
/** "Story" and "fighting" say no more than the color of their area. */
const SAYS_NOTHING = new Set(["story.importance", "fight.amount", "view.busy_screen", "asks.learning", "growth.levels", "shape.quests", "shape.matches", "shape.endless", "sound.voices"]);
/** Half and quarter strengths count little, so that one thing done fully beats five that are only there. */
const POWER = 2.5;
/** What a value of the table counts, worked out once for the few that there are. What nobody could judge counts as nothing. */
const STRENGTH = Float32Array.from({ length: UNKNOWN + 1 }, (_, value) => (value === UNKNOWN ? 0 : (value / FULL) ** POWER));
/** So much a word counts from an area that hardly matters in a game. Without it, a rare word from there would come first. */
const LEAST_SHARE = 0.4;

/** The handful of words that make a game what it is, the most telling first. None without a fingerprint. */
export async function ownWords(sql: Database, gameId: number): Promise<OwnWord[]> {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const row = feel.prints.row.get((await judgedAs(sql, [gameId]))(gameId));
  if (row === undefined) return [];
  const rank = rankIn(feel.prints);
  const felt = feltIn(feel, row).map((one) => ({ ...one, weight: one.weight * (LEAST_SHARE + (one.word.area ? rank(row, one.word.area) : 1)) }));
  return pickTelling(feel.prints, felt, { count: MOST, perGroup: 2 }).map(({ word }) => word);
}

/** Everything that a game clearly has, and how much it tells about it. A 10 tells more than a 7 that is just as rare. */
function feltIn({ prints, likeness }: Feel, row: number) {
  return prints.aspects.flatMap(({ address, label, kind }, column) => {
    const score = prints.value(row, column);
    if (kind !== "score" || !score || score < CLEARLY_THERE || SAYS_NOTHING.has(address)) return [];
    const [own, area] = [WORDS.get(address), areaOf(address)];
    // How long a game takes is no feeling.
    if (own && !area) return [];
    return [{ word: { key: address, text: own?.text ?? label.toLowerCase(), area }, column, weight: likeness.standsOut(row, column) * (score / 10) ** 1.5 }];
  });
}

const kept = new WeakMap<Fingerprints, (row: number, area: Area) => number>();

/** For each game and area: the share of all games that have less of it. */
function rankIn(prints: Fingerprints): (row: number, area: Area) => number {
  const known = kept.get(prints);
  if (known) return known;
  const columns = prints.aspects.flatMap(({ address, kind }, column) => {
    const area = areaOf(address);
    return kind === "score" && area ? [{ column, area: AREAS.indexOf(area) }] : [];
  });
  const sums = new Float32Array(prints.size * AREAS.length);
  for (let row = 0; row < prints.size; row += 1) {
    const start = row * prints.aspects.length;
    for (const { column, area } of columns) sums[row * AREAS.length + area]! += STRENGTH[prints.values[start + column]!]!;
  }
  const sorted = AREAS.map((_, area) => Float32Array.from({ length: prints.size }, (__, row) => sums[row * AREAS.length + area]!).sort());
  const find = (row: number, name: Area) => {
    const area = AREAS.indexOf(name);
    const own = sums[row * AREAS.length + area]!;
    let [from, to] = [0, prints.size];
    while (from < to) {
      const middle = (from + to) >> 1;
      if (sorted[area]![middle]! < own) from = middle + 1;
      else to = middle;
    }
    return from / prints.size;
  };
  kept.set(prints, find);
  return find;
}
