import { OPINIONS, type Opinion, type OwnWord, type OwnWords, type PlayState, STATES } from "../../core/taste/verdicts.ts";

/** "Played" isn't offered any more. Games from before still have it, and only theirs show it, so that it can be taken back. */
const OFFERED: readonly PlayState[] = STATES.filter((state) => state !== "played");

/** The words in the order of the keys 1 to 8. The first four have always been there, and the last one answers only where it was said. */
export const BY_KEY: readonly OwnWord[] = [...OPINIONS, "want", ...STATES.filter((state) => state !== "want")];

/** The two corners of a cover: at the left how far somebody is with the game, and at the right what they think of it. */
export type Corner = "left" | "right";
export const wordsIn = (corner: Corner, hasPlayed: boolean): readonly OwnWord[] => (corner === "right" ? OPINIONS : hasPlayed ? STATES : OFFERED);

export const isOpinion = (word: OwnWord): word is Opinion => (OPINIONS as readonly OwnWord[]).includes(word);
export const cornerOf = (word: OwnWord): Corner => (isOpinion(word) ? "right" : "left");
export const saidIn = (corner: Corner, { opinion, state }: OwnWords): OwnWord | undefined => (corner === "right" ? opinion : state);

/** What was said lies at the corner, where it also is while nobody points at the cover. All others keep their order. */
export function orderOf<Word extends OwnWord>(all: readonly Word[], said: Word | undefined): Word[] {
  return said === undefined ? [...all] : [said, ...all.filter((word) => word !== said)];
}

export const orderIn = (corner: Corner, own: OwnWords, hasPlayed = own.state === "played"): OwnWord[] => orderOf(wordsIn(corner, hasPlayed), saidIn(corner, own));
