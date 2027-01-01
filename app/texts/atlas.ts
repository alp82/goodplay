import { both, inDigits } from "../../core/language.ts";

export const overview = both("All areas", "Alle Bereiche");
export const evening = both("Tonight", "Heute Abend");
export const small = both("In small doses", "Am Rande");
export const closeDetail = both("Close detail", "Detail schließen");
export const prominent = both("Prominent", "Deutlich spürbar");
export const lighter = both("A lighter touch", "Am Rande");
export const liked = both("Your kind of thing", "Dein Ding");
export const avoid = both("May put you off", "Könnte dich stören");
export const countOf = both(
  (n: number) => (n === 1 ? "1 trait" : inDigits(n) + " traits"),
  (n) => (n === 1 ? "1 Merkmal" : inDigits(n) + " Merkmale"),
);
export const asStrong = both(
  (n: string, all: string) => `At least this strong in ${n} of ${all} games`,
  (n, all) => `Mindestens so ausgeprägt in ${n} von ${all} Spielen`,
);
export const present = both(
  (n: string, all: string) => `In ${n} of ${all} games`,
  (n, all) => `In ${n} von ${all} Spielen`,
);
export const close = both("Close", "Schließen");
export const credit = both("IGDB", "IGDB");
export const findGames = both("Find games", "Spiele finden");
export const backToTraits = both("Back to traits", "Zu den Merkmalen");
export const removeTrait = both((word: string) => "Remove " + word, (word) => word + " entfernen");
export const clearTraits = both("Clear selection", "Auswahl löschen");
export const nextGames = both("Next games", "Nächste Spiele");
export const previousGames = both("Previous games", "Vorige Spiele");
export const matchingGames = both("Matching games", "Passende Spiele");
export const pause = both("Pause illustrations", "Illustrationen anhalten");
export const resume = both("Play illustrations", "Illustrationen abspielen");
