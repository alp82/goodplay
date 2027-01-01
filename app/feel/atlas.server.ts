import type { Database } from "../../core/db/client.ts";
import { type Fingerprints, frequenciesOf, NOTICED, PLENTY, readFeel } from "../../core/feel/memory.ts";
import { chapters, clock, people, suspend } from "../texts/atlas-chapters.ts";
import { isSpoiler } from "../word-planet/spoilers.ts";
import { LANDS, wordAt } from "../word-planet/words.ts";
import { judgedAs } from "./judged.server.ts";
import { traitName } from "./names.server.ts";

const times = ["under_5", "m5_15", "m15_30", "m30_60", "h1_2", "over_2h"];
const landOf = new Map(LANDS.flatMap((land) => Array.from({ length: land.to - land.from }, (_, i) => [land.from + i, land] as const)));

/** Skip blends, warnings and endings. These other words would repeat a more specific one. */
function chapter(key: string) {
  if (isSpoiler(key) || /^(any\.|warnings\.|story\.ending\.)/.test(key) || key === "story.importance" || key === "play.drafting" || key === "world.beings.insects") return;
  const what = key.split(".").slice(0, 2).join(".");
  const extra = chapters[key] ?? chapters[what] ?? chapters[key.split(".")[0]!];
  if (extra) return extra;
  const word = wordAt(key);
  const land = word ? landOf.get(word.at) : what === "story.told_through" ? LANDS.find((x) => x.en === "How it is told") : undefined;
  if (land) return [land.area, land.en, land.en === "People" ? people : land.name] as const;
}

/** Whether a word belongs in Atlas at all, regardless of its strength. */
export function hasChapter(key: string): boolean {
  return chapter(key) !== undefined;
}

/** One definition of what can be shown, shared by the entrance, Atlas and exact matches.
 * The short description never needs frequencies, sorting or the full texts. */
export function entriesOf(prints: Fingerprints, row: number) {
  const available = prints.aspects.flatMap(({ address: key, label, kind }, col) => {
    const value = prints.value(row, col);
    if (value === null || value < NOTICED) return [];
    const where = chapter(key);
    return where ? [{ key, col, kind, value, label, where }] : [];
  });
  const keys = new Set(available.map((w) => w.key));
  return available.filter((w) => !(w.key === "theme.subjects.sport" && keys.has("play.sport")) && !(w.key === "theme.subjects.love_life" && keys.has("people.dating")));
}

export async function traitsOf(prints: Fingerprints, row: number) {
  const frequency = await frequenciesOf(prints);
  const words = entriesOf(prints, row).map(({ key, label, kind, col, value, where }) => {
    const [area, sign, group] = where;
    const word = wordAt(key);
    const time = key.startsWith("shape.sitting.") ? times.indexOf(key.split(".")[2]!) : -1;
    const text = key === "shape.saving.suspend" ? suspend : (clock[time] ?? word?.text ?? traitName(key, label));
    const { count, known } = frequency(col, value);
    const strong = value >= PLENTY;
    // A yes/no choice is simply present. Only scores can stand out further.
    const weight = kind === "score" ? value : PLENTY;
    return { key, area, group, sign, text, count, known, strong, graded: kind === "score", time, weight, lead: Boolean(word?.isFirst) };
  });
  words.sort((a, b) => b.weight - a.weight || Number(b.lead) - Number(a.lead) || a.count - b.count);
  return words.map(({ weight: _weight, lead: _lead, ...w }) => w);
}

export async function atlasOf(sql: Database, id: number) {
  const feel = await readFeel(sql);
  if (!feel) return [];
  const row = feel.prints.row.get((await judgedAs(sql, [id]))(id));
  return row === undefined ? [] : traitsOf(feel.prints, row);
}

export type Trait = Awaited<ReturnType<typeof traitsOf>>[number];
