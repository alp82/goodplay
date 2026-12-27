import { both, inDigits } from "../../core/language.ts";
import { SIDES } from "../../core/catalog/query.ts";

/** A game's page. */
const list = both((names: string[]) => names.join(" and "), (names) => names.join(" und "));

export const noDateYet = both("No release date yet", "Noch kein Termin");
export const madeBy = both((studios: string[]) => `by ${list(studios)}`, (studios) => `von ${list(studios)}`);
export const runsOn = both((platforms: string) => `On ${platforms}`, (platforms) => `Für ${platforms}`);
export const andMore = both((shown: string, rest: number) => `${shown} and ${rest} more`, (shown, rest) => `${shown} und ${rest} weitere`);
export const about = both("About", "Worum es geht");
export const similar = both("Similar games", "Ähnliche Spiele");
export const allThatFeel = both("All games that feel like this", "Alle Spiele, die sich so anfühlen");
export const nothingSimilar = both("Too little is known about this game to compare it with others.", "Über dieses Spiel ist zu wenig bekannt, um es mit anderen zu vergleichen.");
/** "Sudden insight and humor, too." */
export const alikeIn = both((words: string[]) => `${list(words)}, too`, (words) => `Auch ${list(words)}`);
/** What a reason says about the series or the developer, without its name. */
export const RELATED = both(/(same (?:series|developer)) \(.*?\)(?=,|$)/gi, /(gleiche Reihe|gleiches Studio) \(.*?\)(?=,|$)/gi);

export const otherVersions = both("Other versions", "Andere Versionen");
export const mods = "Mods";
export const bestKnown = both((shown: number, all: number) => `The best known ${shown} of ${inDigits(all)}`, (shown, all) => `Die ${shown} bekanntesten von ${inDigits(all)}`);
export const editions = both({ title: "Editions", many: (count: number) => `${count} ${count === 1 ? "edition" : "editions"}` }, { title: "Editionen", many: (count) => `${count} ${count === 1 ? "Edition" : "Editionen"}` });
export const addons = both({ title: "Add-ons", many: (count: number) => `${count} ${count === 1 ? "add-on" : "add-ons"}` }, { title: "Add-ons", many: (count) => `${count} ${count === 1 ? "Add-on" : "Add-ons"}` });

export const score = both("Score", "Wertung");
export const nobodyRated = both("Neither critics nor players have rated this game yet.", "Weder Presse noch Spieler haben dieses Spiel bisher bewertet.");
export const whatItNeeds = both("What a score needs", "Was es für eine Wertung braucht");
const COUNTED = both(
  { critics: (votes: number) => (votes === 1 ? "review" : "reviews"), players: (votes: number) => (votes === 1 ? "vote" : "votes") },
  { critics: (votes) => (votes === 1 ? "Kritik" : "Kritiken"), players: (votes) => (votes === 1 ? "Stimme" : "Stimmen") },
);
/** "from 12 reviews", or why the side has no score. */
export function sideText(side: "critics" | "players", isScored: boolean, votes: number): string {
  const many = COUNTED[side](2);
  if (votes === 0) return both(`No ${many} yet`, `Noch keine ${many}`);
  const count = `${inDigits(votes)}\u00a0${COUNTED[side](votes)}`;
  return isScored ? both(`from ${count}`, `aus ${count}`) : both(`Too few ${many} for a score (${count})`, `Zu wenige für eine Wertung (${count})`);
}
export const agree = both("Critics and players agree.", "Presse und Spieler sind sich einig.");
export const criticsMore = both((points: number) => `Critics like it ${points} points more than players do.`, (points) => `Die Presse gibt ${points} Punkte mehr als die Spieler.`);
export const playersMore = both((points: number) => `Players like it ${points} points more than critics do.`, (points) => `Die Spieler geben ${points} Punkte mehr als die Presse.`);

export const whereFrom = both("Where the score comes from", "Woher die Wertung kommt");
export const whatTheySay = both("What the sources say", "Was die Quellen sagen");
export const columns = both(
  { source: "Source", says: "Says", counts: "Counts as", reviews: "Reviews" },
  { source: "Quelle", says: "Sagt", counts: "Zählt als", reviews: "Nachlesen" },
);
export const sourceOf = both((site: string, side: "critics" | "players") => `${site} ${side}`, (site, side) => `${site}, ${SIDES[side]}`);
export const tooFewToCount = both("Too few votes to count", "Zu wenige Stimmen");
export const readOn = both((site: string) => `Read on ${site}`, (site) => `Auf ${site} lesen`);
export const inLastDays = both((share: string, days: number) => `${share} in the last ${days} days`, (share, days) => `${share} in den letzten ${days} Tagen`);
export const onSteamDeck = both((share: string) => `${share} on Steam Deck`, (share) => `${share} auf dem Steam Deck`);
export const share = both((percent: number, votes: number) => `${percent}% of ${inDigits(votes)}`, (percent, votes) => `${percent}\u00a0% von ${inDigits(votes)}`);
export const arePositive = both((part: string) => `${part} reviews are positive`, (part) => `${part} Rezensionen sind positiv`);
export const rated = both(
  (value: number, most: number, votes: number, side: "critics" | "players") => `${value.toFixed(1)} of ${most} from ${inDigits(votes)} ${side === "critics" ? "critic review" : "rating"}${votes === 1 ? "" : "s"}`,
  (value, most, votes, side) => `${value.toFixed(1).replace(".", ",")} von ${most} aus ${inDigits(votes)} ${side === "critics" ? (votes === 1 ? "Kritik" : "Kritiken") : votes === 1 ? "Bewertung" : "Bewertungen"}`,
);

export const facts = both("Facts", "Fakten");
export const fact = both({
  platforms: "Platforms", genres: "Genres", themes: "Themes", perspective: "Perspective", voices: "Voices in", texts: "Texts in", developer: "Developer", publisher: "Publisher",
  others: "Also worked on it", series: "Series", names: "Also known as",
}, {
  platforms: "Plattformen", genres: "Genres", themes: "Themen", perspective: "Perspektive", voices: "Sprachausgabe", texts: "Texte", developer: "Entwickler", publisher: "Publisher",
  others: "Auch beteiligt", series: "Reihe", names: "Auch bekannt als",
});
export const releases = both("Releases", "Veröffentlichungen");
export const platformName = both((name: string) => name, (name) => (name === "Unknown platform" ? "Plattform unbekannt" : name));
/** "north_america" is North America. */
export const region = both((name: string) => name.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()), (name) => name);
export const elsewhere = both("Elsewhere", "Anderswo");
export const igdbSource = both("IGDB, the source of these facts", "IGDB, die Quelle dieser Fakten");
export const more = both((count: number) => `${count} more`, (count) => `${count} weitere`);

export const howToPlay = both("How to play it", "So spielt man es");
export const ways = both(
  { alone: "Alone", together: "Together", against: "Against each other", others: "With others", crowd: "With many others" },
  { alone: "Allein", together: "Zusammen", against: "Gegeneinander", others: "Mit anderen", crowd: "Mit vielen anderen" },
);
export const places = both({ screen: "on one screen", room: "in one room", online: "online", unknown: "" }, { screen: "an einem Bildschirm", room: "in einem Raum", online: "online", unknown: "" });
export const or = both(" or ", " oder ");
export const upTo = both((players: number, where: string) => `${players === 2 ? "" : "up to "}${inDigits(players)} ${where}`, (players, where) => `${players === 2 ? "zu zweit" : `bis zu ${inDigits(players)}`} ${where}`);
export const otherLanguages = both((count: number) => `${count} other ${count === 1 ? "language" : "languages"}`, (count) => `${count} weitere ${count === 1 ? "Sprache" : "Sprachen"}`);
export const notKnown = both((language: string) => `No ${language} known`, (language) => `Kein ${language} bekannt`);
export const inLanguage = both((language: string) => `In ${language}`, (language) => `Auf ${language}`);
export const voicesAndTexts = both("voices and texts", "Sprachausgabe und Texte");
export const voices = both("voices", "Sprachausgabe");
export const texts = both("texts", "Texte");
export const voicesIn = both((language: string) => `voices in ${language}`, (language) => `Sprachausgabe auf ${language}`);
/** What this language calls English. */
export const english = both("English", "Englisch");
export const age = both((from: number | null) => (from === null ? "With a parent" : from <= 3 ? "For everyone" : `Ages ${from}+`), (from) => (from === null ? "Mit Eltern" : from <= 3 ? "Für alle" : `Ab ${from}`));

/** After the date: "early access". A German noun keeps its capital. */
export const statusInLine = both((status: string) => status.toLowerCase(), (status) => status);
export const awards = both("Awards", "Auszeichnungen");
export const awardsFrom = both((others: number) => (others > 0 ? `${others} more on ` : "From "), (others) => (others > 0 ? `${others} weitere auf ` : "Von "));
export const criticsEach = both("Critics one by one", "Kritiken im Einzelnen");
export const from = both("From", "Von");
export const and = both(" and ", " und ");

export const criticsOf100 = both((points: number) => `Critics: ${points} of 100.`, (points) => `Presse: ${points} von 100.`);
export const playersOf100 = both((points: number) => `Players: ${points} of 100.`, (points) => `Spieler: ${points} von 100.`);
/** For a search engine, about a game that nobody has described in this language. */
export const inShort = both(null as string | null, "Wie es sich spielt, worauf es läuft und welche Spiele ihm ähnlich sind.");

export const yourSaying = both("You and this game", "Du und dieses Spiel");
export const backTo = both("Back to ", "Zurück zu: ");
export const to = both("To ", "Weiter zu: ");

