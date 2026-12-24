import { picturesFolder, picturesLimit } from "../core/config.ts";
import { Pictures } from "../core/pictures/index.ts";
import { sql } from "./database.server.ts";
import { tally } from "./tally.server.ts";

// The development server loads this module again after every change, and two would look after the same folder.
const kept = globalThis as { goodplayPictures?: Pictures };

function open(): Pictures {
  const pictures = new Pictures({ sql, folder: picturesFolder(), most: picturesLimit(), from: process.env.GOODPLAY_PICTURES_FROM, tally });
  pictures.lookAfter();
  return pictures;
}

export const pictures = (kept.goodplayPictures ??= open());
