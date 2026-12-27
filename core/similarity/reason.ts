import type { Reason, TraitKind } from "./similar.ts";
import { meaningOf } from "./vocabulary.ts";
import { sharedName } from "./german.ts";
import { both } from "../language.ts";

/** The kind under which a trait's name is stored in `terms`. */
export const TERM_KIND: Record<TraitKind | "platform", string> = {
  series: "series",
  franchise: "franchise",
  developer: "company",
  keyword: "keyword",
  theme: "theme",
  genre: "genre",
  mode: "mode",
  perspective: "perspective",
  platform: "platform",
};

/** What a label is inside of a sentence. A German noun keeps its capital. */
const inSentence = both((label: string) => label.charAt(0).toLowerCase() + label.slice(1), (label) => label);

/** One short line on why a game is suggested, such as "Same developer (Valve), shares portals and puzzles". */
export function describeReasons(reasons: Reason[], nameOf: (kind: string, id: number) => string | undefined, inCommon: string[] = []): string {
  const parts: string[] = [];
  const shared: string[] = [];
  for (const reason of reasons) {
    const name = nameOf(TERM_KIND[reason.kind], reason.id);
    if (!name) continue;
    const isRelated = reason.kind === "series" || reason.kind === "franchise" || reason.kind === "developer";
    if (inCommon.length > 0 && !isRelated) continue;
    if (reason.kind === "platform") parts.push(`${both("also on", "auch auf")} ${name}${reason.year === null ? "" : `, ${reason.year}`}`);
    else if (reason.kind === "series" || reason.kind === "franchise") parts.push(`${both("same series", "gleiche Reihe")} (${name})`);
    else if (reason.kind === "developer") parts.push(`${both("same developer", "gleiches Studio")} (${name})`);
    else shared.push(sharedName(meaningOf(reason.kind, name)?.label ?? name));
  }
  if (shared.length > 0) parts.push(`${both("shares", "teilt")} ${listNames([...new Set(shared)])}`);
  // Labels can have a comma of their own, such as "one idea, taken far".
  if (inCommon.length > 0) parts.push(`${both("in common", "gemeinsam")}: ${inCommon.map(inSentence).join(" · ")}`);
  const line = parts.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

function listNames(names: string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} ${both("and", "und")} ${names.at(-1)}`;
}
