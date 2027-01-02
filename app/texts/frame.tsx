import type { ReactNode } from "react";
import { both, inDigits } from "../../core/language.ts";

/** What stands around every page: its header, its footer, and what shows when there is no page. */
export const skip = both("Skip to the content", "Zum Inhalt springen");
export const allMadeUp = both("Made-up data for testing. None of these games or scores are real.", "Erfundene Daten zum Testen. Keins dieser Spiele und keine Wertung ist echt.");
export const mainMenu = both("Main", "Hauptmenü");
export const byFeel = both("By feel", "Nach Gefühl");
export const allGames = both("All games", "Alle Spiele");
export const topGames = both("Top games", "Top-Spiele");
export const forYou = both("For you", "Für dich");
export const myLists = both("My lists", "Meine Listen");
export const yourAccount = both("Your account", "Dein Konto");
export const signIn = both("Sign in", "Anmelden");

export const findGame = both("Find a game", "Spiel suchen");
export const search = both("Search", "Suchen");
export const closeSearch = both("Close the search", "Suche schließen");

export const wrongTitles = both(
  { missing: "Not found - GoodPlay", busy: "Too busy right now - GoodPlay", failed: "Something went wrong - GoodPlay" },
  { missing: "Nicht gefunden - GoodPlay", busy: "Gerade zu viel los - GoodPlay", failed: "Etwas ist schiefgegangen - GoodPlay" },
);
export const wrong = both(
  { missing: "We don't know this page", busy: "GoodPlay is too busy right now", failed: "Something went wrong" },
  { missing: "Diese Seite kennen wir nicht", busy: "Bei GoodPlay ist gerade zu viel los", failed: "Etwas ist schiefgegangen" },
);
export const missingWhy = both("The game may have been removed, or the address has a typo.", "Vielleicht gibt es das Spiel nicht mehr, oder die Adresse hat einen Tippfehler.");
export const failedWhy = both("The page could not be loaded. Try again in a moment.", "Die Seite ließ sich nicht laden. Versuch es gleich noch mal.");
export const errorNumber = both((rid: string) => `Error number: ${rid}`, (rid) => `Fehlernummer: ${rid}`);
export const searchAll = both("Search all games", "Alle Spiele durchsuchen");
export const tryAgain = both("Try again", "Noch mal versuchen");

export const scoreWorks = both("How the score works", "So entsteht die Wertung");
/** The same where there is little room: only what stands in `long` goes away. */
export const scoreShort = both(
  (long: (text: string) => ReactNode) => <>{long("How the ")}<i>score</i>{long(" works")}</>,
  (long) => <>{long("So entsteht die ")}<i>Wertung</i></>,
);
export const contact = both("Contact and privacy", "Impressum und Datenschutz");
export const contactShort = both(
  (long: (text: string) => ReactNode) => <>Contact{long(" and privacy")}</>,
  (long) => <>Impressum{long(" und Datenschutz")}</>,
);
export const dataFrom = both("Data from", "Daten von");
export const madeBy = both("Made by", "Gemacht von");
export const onX = both("on X", "auf X");
export const forFilms = both("For films and series", "Für Filme und Serien");
/** Lists of games, and what they can be kept to. */
export const games = both((count: number) => `${inDigits(count)} ${count === 1 ? "game" : "games"}`, (count) => `${inDigits(count)} ${count === 1 ? "Spiel" : "Spiele"}`);
export const gamesForYou = both("Games for you", "Spiele für dich");
export const withThisName = both("Games with this name", "Spiele mit diesem Namen");
export const yourSearch = both("Your search", "Deine Suche");
/** What the switch at the top is for whoever hears it. */
export const languageIs = both((name: string) => `Language: ${name}`, (name) => `Sprache: ${name}`);
