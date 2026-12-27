import { germanTitles } from "../../core/catalog/german-titles.ts";
import type { GermanReader } from "../../core/feel/german.ts";
import { readGerman } from "../../core/feel/german.ts";
import { LANGUAGE } from "../../core/language.ts";
import { sql } from "../database.server.ts";
import { NAMES } from "./names.server.ts";

let titles: ReadonlySet<string> = new Set();
const reader = LANGUAGE === "de" ? readGerman(NAMES, { has: (title) => titles.has(title) }) : null;

/** Reads what somebody types on a German page. Null on an English one. */
export async function germanReader(): Promise<GermanReader | null> {
  if (reader) titles = (await germanTitles(sql)).all;
  return reader;
}
