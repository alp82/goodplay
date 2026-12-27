import { both } from "../../core/language.ts";

/** The line that chooses games: its filters, their panels, and what it says about them. */
/** "1998", "1990 to 1999", "Since 1998" or "Until 1998". */
export const until = both((year: number) => `Until ${year}`, (year) => `Bis ${year}`);
export const since = both((year: number) => `Since ${year}`, (year) => `Seit ${year}`);
export const fromTo = both((from: number, to: number) => `${from} to ${to}`, (from, to) => `${from} bis ${to}`);
export const anyYear = both("Any year", "Jedes Jahr");
export const fromYear = both("From year", "Ab Jahr");
export const toYear = both("To year", "Bis Jahr");
export const now = both("Now", "Heute");
export const decade = both((from: number) => `${from}s`, (from) => `${from}er`);
/** The filters, as their buttons and lists call them. */
export const kind = both("Kind", "Art");
export const platform = both("Platform", "Plattform");
export const year = both("Year", "Jahr");
export const withWhom = both("With whom", "Mit wem");
export const age = both("Age", "Alter");
/** An age that somebody chose, short enough for the line. */
export const ageIs = both((years: number) => `Age ${years}`, (years) => `Alter ${years}`);
export const anyAge = both("Any age", "Jedes Alter");
export const score = both("Score", "Wertung");
export const feel = both("Feel", "Gefühl");
export const genre = both("Genre", "Genre");
export const theme = both("Theme", "Thema");
export const alone = both("Alone or together", "Allein oder zusammen");
export const anyPlatform = both("Any platform", "Jede Plattform");
export const anyGenre = both("Any genre", "Jedes Genre");
export const anyTheme = both("Any theme", "Jedes Thema");
export const mostGames = both("With the most games", "Mit den meisten Spielen");
export const allOthers = both("All others", "Alle anderen");
export const includeErotic = both("Include erotic games", "Auch erotische Spiele");
export const andUp = both((least: number) => `${least} and up`, (least) => `Ab ${least}`);
export const scoreAtLeast = both("Score at least", "Wertung mindestens");
export const onlyScored = both(
  (side: "critics" | "both" | "players") => `Only games that ${side === "both" ? "both critics and players" : side} have scored`,
  (side) => `Nur Spiele mit einer Wertung von ${{ both: "Presse und Spielern", critics: "der Presse", players: "Spielern" }[side]}`,
);
export const filterGames = both("Filter the games", "Spiele filtern");
export const letGoOfAll = both("Let go of everything", "Alles zurücksetzen");
export const chosen = both("Chosen", "Ausgewählt");
export const noneOfThese = both("No game here has any of these", "Kein Spiel hier hat etwas davon");
/** Each has to fit a narrow field. */
export const lineHint = both("Cozy, dragons, PS5 …", "Drachen, Horror, PS5 …");
export const tabTakes = both((text: string) => `${text}, Tab takes it`, (text) => `${text}, Tab übernimmt es`);
/** "80 points and up", and whose points when a side is picked. */
export const points = both(
  (least: number, side: "critics" | "both" | "players") => `${least} points and up${side === "both" ? "" : ` from ${side}`}`,
  (least, side) => `Ab ${least} Punkten${{ both: "", critics: " von der Presse", players: " von Spielern" }[side]}`,
);
export const perhapsPlay = both((text: string) => `Perhaps ${text[0]!.toLowerCase()}${text.slice(1)}`, (text) => `Vielleicht ${text[0]!.toLowerCase()}${text.slice(1)}`);
export const listDescription = both(
  (title: string, side: "critics" | "both" | "players") => `${title}. Scores from ${side === "both" ? "critics and players" : side} where available.`,
  (title, side) => `${title}. Mit Wertungen von ${{ both: "Presse und Spielern", critics: "der Presse", players: "Spielern" }[side]}, wo es sie gibt.`,
);
