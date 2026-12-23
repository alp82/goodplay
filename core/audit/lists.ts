import { readFileSync } from "node:fs";
import { join } from "node:path";

/** What a listed game must be in the catalog. An "addon" has no page of its own and leads to its main game. */
export type FamousKind = "game" | "remake" | "remaster" | "expanded" | "bundle" | "mod" | "addon";

/** A game that nobody may miss, as public lists that are independent of IGDB name it. */
export interface FamousGame {
  year: number;
  kind: FamousKind;
  name: string;
  /** Only where the list is sure which Steam app is the game. */
  steamApp: string | null;
  /** The public lists it comes from. docs/catalog-quality.md says what they are. */
  from: string[];
}

/** What somebody types, and the game that has to come up for it. */
export interface Search {
  /** Which way of typing it stands for, such as "short" or "typo". */
  way: string;
  text: string;
  name: string;
  year: number;
  /** The last place that is still good: 1, or up to 3 where several games deserve the first. */
  place: number;
}

export const readFamousGames = (): FamousGame[] =>
  rows("famous-games.tsv").map(([year, kind, name, steamApp, from]) => ({
    year: Number(year), kind: kind as FamousKind, name: name!, steamApp: steamApp || null, from: from!.split(","),
  }));

export const readSearches = (): Search[] =>
  rows("searches.tsv").map(([way, text, name, year, place]) => ({
    way: way!, text: text!, name: name!, year: Number(year), place: Number(place),
  }));

/** The year each of IGDB's bigger platforms was first sold, or first ran something anyone could get. */
export const readPlatformYears = (): { platform: number; year: number }[] =>
  rows("platform-years.tsv").map(([platform, year]) => ({ platform: Number(platform), year: Number(year) }));

/** One line for each entry, its columns apart by tabs. The first line names them. */
function rows(file: string): string[][] {
  const [, ...lines] = readFileSync(join(import.meta.dirname, file), "utf8").trimEnd().split("\n");
  return lines.map((line) => line.split("\t"));
}
