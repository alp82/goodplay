import type { Reason, TraitKind } from "./similar.ts";

/** The kind under which a trait's name is stored in `terms`. */
export const TERM_KIND: Record<TraitKind | "platform", string> = {
  series: "series",
  franchise: "franchise",
  developer: "company",
  keyword: "keyword",
  theme: "theme",
  genre: "genre",
  perspective: "perspective",
  platform: "platform",
};

/** One short line on why a game is suggested, such as "Same developer (Valve), shares portals and puzzle". */
export function describeReasons(reasons: Reason[], nameOf: (kind: string, id: number) => string | undefined): string {
  const parts: string[] = [];
  const shared: string[] = [];
  for (const reason of reasons) {
    if (reason.kind === "neighbour") {
      parts.push("suggested by IGDB");
      continue;
    }
    const name = nameOf(TERM_KIND[reason.kind], reason.id);
    if (!name) continue;
    if (reason.kind === "platform") parts.push(`also on ${name}${reason.year === null ? "" : `, ${reason.year}`}`);
    else if (reason.kind === "series" || reason.kind === "franchise") parts.push(`same series (${name})`);
    else if (reason.kind === "developer") parts.push(`same developer (${name})`);
    else shared.push(reason.kind === "keyword" ? name : lowerCase(name));
  }
  if (shared.length > 0) parts.push(`shares ${listNames(shared)}`);
  const line = parts.join(", ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}

/** Genres are written like headings, such as "Role-playing (RPG)". Within a sentence only abbreviations stay large. */
function lowerCase(name: string): string {
  return name.replace(/\b[A-Z][a-z]+/g, (word) => word.toLowerCase());
}

function listNames(names: string[]): string {
  return names.length === 1 ? names[0]! : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;
}
