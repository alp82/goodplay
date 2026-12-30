import { both } from "../../core/language.ts";

export const where = both("Where to play", "Wo du spielen kannst");
export const unknown = both("No known shop for this game.", "Kein Shop bekannt.");
export const upcoming = both("Not yet released", "Noch nicht erschienen");
export const wordle = both("Play at NYT Games", "Bei NYT Games spielen");
export const free = both("Steam · Free to play", "Steam · Kostenlos spielbar");
export const others = both((count: number) => count === 1 ? "One more shop" : `${count} more shops`, (count) => count === 1 ? "Ein weiterer Shop" : `${count} weitere Shops`);
