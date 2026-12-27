import { both, inDigits, inQuotes } from "../../core/language.ts";
export const gamesLeft = both((count: number, isMore: boolean) => (count === 1 && !isMore ? "game" : "games"), (count, isMore) => (count === 1 && !isMore ? "Spiel" : "Spiele"));
export const showGames = both("Show games", "Spiele zeigen");
export const order = both("Order", "Reihenfolge");
export const without = both((what: string) => `Without ${what}`, (what) => `Ohne ${inQuotes(what)}`);
export const withoutThis = both("Without ", "Ohne: ");

export const nothingIsAll = both("Nothing is all of that.", "Nichts davon ist alles zugleich.");
export const nothingMatches = both("No game matches.", "Kein Spiel passt.");
export const onlyGhost = both("Nobody here but a ghost", "Hier spukt nur ein Geist");
export const showAll = both("Show all games", "Alle Spiele zeigen");
export const results = both("Results", "Ergebnisse");
export const foundAsRest = both((rest: string) => `Found as … ${rest}`, (rest) => `Gefunden als … ${rest}`);
export const foundAs = both((name: string) => `Found as ${name}`, (name) => `Gefunden als ${name}`);
export const manyWithout = both((many: string, what: string) => `${many} without ${what}`, (many, what) => `${many} ohne ${inQuotes(what)}`);
export const forSure = both("for sure", "sicher");
export const perhaps = both("perhaps", "vielleicht");

export const pages = both("Pages", "Seiten");
export const previousPage = both("Previous page", "Vorherige Seite");
export const nextPage = both("Next page", "Nächste Seite");
export const pageOf = both((page: number, count: number | null) => `Page ${inDigits(page)}${count === null ? "" : ` of ${inDigits(count)}`}`, (page, count) => `Seite ${inDigits(page)}${count === null ? "" : ` von ${inDigits(count)}`}`);
export const years = both("Years", "Jahre");
export const allTime = both("All time", "Alle Jahre");

/** The field in the header. */
export const gamesBelow = both((count: number) => `${count} ${count === 1 ? "game" : "games"} below`, (count) => `${count} ${count === 1 ? "Spiel" : "Spiele"} darunter`);
export const moreGames = both("More games", "Mehr Spiele");
export const allGames = both((count: number) => `All ${inDigits(count)} games`, (count) => `Alle ${inDigits(count)} Spiele`);

/** The deck of cards for whoever can't decide. */
export const pickOne = both("Pick one for me", "Such mir eins aus");
export const forYou = both("A game for you", "Ein Spiel für dich");
export const seeIt = both("See this game", "Spiel ansehen");
export const stop = both("Stop", "Stopp");
export const somethingElse = both("Something else", "Was anderes");
export const close = both("Close", "Schließen");

/** The buttons of a controller. */
export const LEGEND = both({
  wall: [["A", "Open"], ["B", "Back"], ["Y", "Pick one for me"]],
  feel: [["A", "Open"], ["B", "Back"], ["LB RB", "Ideas"], ["LT RT", "Less, more"], ["X", "Remove"]],
}, {
  wall: [["A", "Öffnen"], ["B", "Zurück"], ["Y", "Such mir eins aus"]],
  feel: [["A", "Öffnen"], ["B", "Zurück"], ["LB RB", "Ideen"], ["LT RT", "Weniger, mehr"], ["X", "Entfernen"]],
});
export const bestOfAll = both("The best of all games", "Die besten aller Spiele");
export const withoutScore = both("Without a complete score", "Ohne vollständige Wertung");
export const and = both("and ", "und ");
export const or = both(" or ", " oder ");
export const butWithout = both((what: string) => `without ${what}`, (what) => `ohne ${inQuotes(what)}`);
