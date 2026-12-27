import { both } from "../../core/language.ts";

/** The signs on a cover. */
export const youAnd = both((game: string) => `You and ${game}`, (game) => `Du und ${game}`);
export const changeIt = both((said: string, game: string) => `You said: ${said}. Change it for ${game}`, (said, game) => `Du hast gesagt: ${said}. Für ${game} ändern`);
export const saySomething = both((game: string) => `Say something about ${game}`, (game) => `Etwas zu ${game} sagen`);
export const howWasIt = both("How was it?", "Wie war’s?");
