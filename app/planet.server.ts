import { planetFolder } from "../core/config.ts";
import { planetFile } from "../core/planet/address.ts";
import { Sheets } from "../core/planet/sheets.ts";
import { sql } from "./database.server.ts";
import { pictures } from "./pictures.server.ts";
import type { PlanetGround } from "./planet/stage";

// The development server loads this module again after every change, and two would write the same files.
const kept = globalThis as { goodplayPlanet?: Sheets };

const COVER = "cover_big";
/** So many hang side by side on it, or have sharp pictures first. The best is in the middle. */
const IN_ORDER = 60;
/** With a computer so many stand together in front, because those that run well are what somebody has asked for. */
const IN_FRONT = 400;

function open(): Sheets {
  const sheets = new Sheets({
    sql, folder: planetFolder(),
    covers: { get: (id) => pictures.get({ size: COVER, id }, "ourselves"), isHere: (id) => pictures.isHere({ size: COVER, id }) },
  });
  sheets.lookAfter();
  return sheets;
}

/** What the browser needs to show certain games on the planet: the map, a bit for each of them on it, and the first of them in their order. With null nobody looks for any. `hasFront` keeps the first ones together. Without a planet nothing. */
export function onPlanet(ids: number[] | null, hasFront = false): PlanetGround | null {
  if (!planet.shown) return null;
  const { index, file, map } = planet.shown;
  const ground = { file: planetFile(file), start: map.start };
  if (ids === null) return { ...ground, found: null, first: [] };
  const numbers = ids.flatMap((id) => index.get(id) ?? []);
  const bits = Buffer.alloc(Math.ceil(index.size / 8));
  for (const number of numbers) bits[number >> 3]! |= 1 << (number & 7);
  return { ...ground, found: bits.toString("base64"), first: numbers.slice(0, hasFront ? IN_FRONT : IN_ORDER), ...(hasFront && { hasFront }) };
}

export const planet = (kept.goodplayPlanet ??= open());
