import { type WordFile, readWordFile } from "../../core/word-planet/address.ts";
import { EMPTY_FORM, ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import type { WallGame } from "./walls.server.ts";

// With "Your taste" the planet holds the games that suit somebody. Who that is goes to the server in the body of a question, and never in an address.

/** What the last answer was for. */
let known: ReturnType<typeof formNow> | null = null;
/** Whether somebody has said something about games since then. */
export const isOld = (): boolean => known !== formNow();

/** Null while too little is known about them. */
export async function bringOwn(filter: string, map: string): Promise<{ file: WordFile; own: number[] } | null> {
  const form = formNow();
  known = form;
  if (form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED) return null;
  const answer = await askOnce("planet", form, { search: filter, map }, new AbortController().signal);
  if (answer === null || answer === "other map") return null;
  const bytes = Uint8Array.from(atob(answer.file), (letter) => letter.charCodeAt(0));
  return { file: readWordFile(bytes.buffer), own: answer.games };
}
export async function bringOwnWall(words: string[], games: number[], map: string): Promise<WallGame[]> {
  const wall = await askOnce("wall", EMPTY_FORM, { words, games, map }, new AbortController().signal);
  if (wall === null || wall === "other map") throw new Error("There is no such wall");
  return wall;
}
