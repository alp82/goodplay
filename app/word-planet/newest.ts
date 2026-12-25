import { WORD_PLANET } from "../../core/word-planet/address.ts";
import { bring } from "../planet/bring.ts";

/** The file with the games of each word, and the map of the planet of all games whose numbers it has. */
export interface Ground {
  file: string;
  map: string;
}

/** The planet that visitors get now. Its file is here by then, so the one that somebody looks at stays until the new one can take its place. */
export async function newestGround(): Promise<Ground | null> {
  const ground = (await (await bring(`${WORD_PLANET}/now`, { cache: "no-store" })).json()) as Ground | null;
  if (ground) await (await bring(ground.file)).arrayBuffer();
  return ground;
}
