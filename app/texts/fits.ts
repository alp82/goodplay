import { both, inDigits } from "../../core/language.ts";

/** How a game fits somebody, on its page. */
/** What this game is to somebody. */
export const takes = both({ loved: "You loved it", fine: "You found it fine", no: "It wasn’t for you" }, { loved: "Das liebst du", fine: "Das fandest du okay", no: "Das war nichts für dich" });
export const forYou = both("Is it for you?", "Ist das was für dich?");
export const answerMissing = both("The answer didn’t arrive.", "Die Antwort kam nicht an.");
export const pickMore = both(
  (missing: number) => `Pick ${["", "one more game", "two more games"][missing] ?? "three games"} you loved`,
  (missing) => `Wähl ${["", "noch ein Spiel", "noch zwei Spiele"][missing] ?? "drei Spiele"}, ${missing === 1 ? "das" : "die"} du liebst`,
);
export const backToGame = both("Back to the game", "Zurück zum Spiel");
export const gameNotDescribed = both("Nobody has described this game yet.", "Dieses Spiel hat noch niemand beschrieben.");
export const itHas = both("It has", "Mit dabei:");
export const butAlso = both("But also", "Aber auch");
export const littleToDo = both("It has little to do with the games you know.", "Es hat wenig mit den Spielen zu tun, die du kennst.");
/** The signs on a cover. */
export const youAndThis = both("You and this game", "Du und dieses Spiel");
export const gameplay = both("Gameplay", "Gameplay");
export const putsOff = both(" (puts you off)", " (stört dich)");
export const goesFor = both(" (you go for it)", " (dein Ding)");
export const explore = both(
  (count: number) => count === 1 ? "Explore one trait" : `Explore all ${inDigits(count)} traits`,
  (count) => count === 1 ? "Merkmal entdecken" : `Alle ${inDigits(count)} Merkmale entdecken`,
);
