import { type WordFile, readWordFile } from "../../core/word-planet/address.ts";
import { EMPTY_FORM, ENOUGH_LOVED } from "../../core/taste/verdicts.ts";
import type { Choice } from "../computer/parts.ts";
import { ask } from "../computer/store.ts";
import { OTHER_MAP } from "../../core/planet/address.ts";
import { Refused } from "../planet/bring.ts";
import { askOnce } from "../taste/ask.ts";
import { formNow } from "../taste/store.ts";
import type { Wanted } from "./left.ts";
import type { WallGame } from "./walls.server.ts";

// With "Your taste" the planet holds the games that suit somebody, and with a computer those that there are for one. Whose that is goes to the server in the body of a question, and never in an address.

/** What the server says when it has numbered its games anew. */
const OTHER = "other map";
/** What the last answer was for. */
let known: ReturnType<typeof formNow> | null = null;
/** Whether somebody has said something about games since then. */
export const isOld = (): boolean => known !== formNow();

const fileIn = (text: string): WordFile => readWordFile(Uint8Array.from(atob(text), (letter) => letter.charCodeAt(0)).buffer);
/** The same for everybody with such a computer, so its games are asked for by what the line says. */
async function askFor<Answer>(what: string, filter: string, pc: Choice, map: string): Promise<Answer> {
  const answer = await ask<Answer | typeof OTHER | null>(`/${what}${filter && `&${filter}`}&map=${map}`, pc, new AbortController().signal);
  if (answer === OTHER) throw new Refused(what, OTHER_MAP);
  if (answer === null) throw new Error("There is no such answer");
  return answer;
}

/** `own` are the games that suit them. Null while too little is known about them. */
export async function bringOwn(wanted: Wanted, isForMe: boolean, map: string): Promise<{ file: WordFile; own: number[] | null } | null> {
  const { filter, pc } = wanted;
  const form = formNow();
  known = form;
  if (isForMe && form.games.filter(({ verdict }) => verdict === "loved").length >= ENOUGH_LOVED) {
    const answer = await askOnce("planet", form, { search: filter, map, computer: pc?.computer }, new AbortController().signal);
    if (answer !== null && answer !== OTHER) return { file: fileIn(answer.file), own: answer.games };
  }
  return pc && { file: fileIn(await askFor("words?", filter, pc, map)), own: null };
}
export async function bringOwnWall(words: string[], { filter, pc }: Wanted, games: number[] | null, map: string): Promise<WallGame[]> {
  if (!games && pc) return askFor(`wall?of=${words.join(",")}`, filter, pc, map);
  const wall = await askOnce("wall", EMPTY_FORM, { words, games, map, computer: pc?.computer }, new AbortController().signal);
  if (wall === null || wall === OTHER) throw new Error("There is no such wall");
  return wall;
}
