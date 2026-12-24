import { planetFolder } from "../core/config.ts";
import { Sheets } from "../core/planet/sheets.ts";
import { sql } from "./database.server.ts";
import { pictures } from "./pictures.server.ts";

// The development server loads this module again after every change, and two would write the same files.
const kept = globalThis as { goodplayPlanet?: Sheets };

const COVER = "cover_big";

function open(): Sheets {
  const sheets = new Sheets({
    sql, folder: planetFolder(),
    covers: { get: (id) => pictures.get({ size: COVER, id }, "ourselves"), isHere: (id) => pictures.isHere({ size: COVER, id }) },
  });
  sheets.lookAfter();
  return sheets;
}

export const planet = (kept.goodplayPlanet ??= open());
