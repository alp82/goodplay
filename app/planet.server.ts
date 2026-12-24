import { planetFolder } from "../core/config.ts";
import { Sheets } from "../core/planet/sheets.ts";
import { sql } from "./database.server.ts";
import { pictures } from "./pictures.server.ts";

// The development server loads this module again after every change, and two would write the same files.
const kept = globalThis as { goodplayPlanet?: Sheets };

const COVER = "cover_big";
/** So many hang side by side on it, or have sharp pictures first. The best is in the middle. */
const IN_ORDER = 60;

function open(): Sheets {
  const sheets = new Sheets({
    sql, folder: planetFolder(),
    covers: { get: (id) => pictures.get({ size: COVER, id }, "ourselves"), isHere: (id) => pictures.isHere({ size: COVER, id }) },
  });
  sheets.lookAfter();
  return sheets;
}

/** What the browser needs to show certain games on the planet: a bit for each one on the map, and the first of them in their order. Without a planet nothing. */
export function onPlanet(ids: number[]): { found: string; first: number[] } | null {
  if (!planet.shown) return null;
  const { index } = planet.shown;
  const numbers = ids.flatMap((id) => index.get(id) ?? []);
  const bits = Buffer.alloc(Math.ceil(index.size / 8));
  for (const number of numbers) bits[number >> 3]! |= 1 << (number & 7);
  return { found: bits.toString("base64"), first: numbers.slice(0, IN_ORDER) };
}

export const planet = (kept.goodplayPlanet ??= open());
