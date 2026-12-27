import { both, inDigits } from "../../core/language.ts";

/** Finding by feel. The words for a feel themselves are in `app/feel/words.ts` and `app/word-planet/words.ts`. */
const listed = both((words: string[]) => words.join(" and "), (words) => words.join(" und "));
export const likeWord = both("Like", "Wie");
export const and = both("and", "und");
export const but = both("but", "aber");
export const forTaste = both(", for your taste", ", nach deinem Geschmack");
export const Upcoming = both("Upcoming", "Kommt noch");

export const allWords = both("All words", "Alle Wörter");
export const words = both("Words", "Wörter");
export const whichGames = both("Which games", "Welche Spiele");
export const guessIt = both("Guess the game", "Errate das Spiel");
export const whatToPlay = both("What do you feel like playing?", "Worauf hast du Lust?");
export const ideas = both("Ideas", "Ideen");
export const otherIdeas = both("Other ideas", "Andere Ideen");
export const howItShouldFeel = both("What it should feel like", "Wie es sich anfühlen soll");
export const startOver = both("Start over", "Von vorn anfangen");
export const remove = both("Remove", "Entfernen");
export const openPage = both("Open its page", "Zur Seite des Spiels");
export const add = both((all: string[]) => `Add ${listed(all)}`, (all) => `${listed(all)} hinzufügen`);

/** The field at the end of the sentence. */
/** What the list calls something, inside of a sentence. A German noun keeps its capital. */
export const smallLabel = both((label: string) => label.toLowerCase(), (label) => label);
export const goOn = both("and …", "und …");
export const orFeeling = both("or a feeling, a word", "oder ein Gefühl, ein Wort");
export const aFeeling = both("A feeling, a word", "Ein Gefühl, ein Wort");
export const beginWith = both("A game you love, a feeling, or a word", "Ein Spiel, das du liebst, ein Gefühl oder ein Wort");
export const addOne = both("Add a game, a feeling or a word", "Ein Spiel, ein Gefühl oder ein Wort hinzufügen");
export const suggestions = both((count: number, first: string) => `${count} ${count === 1 ? "suggestion" : "suggestions"} below. Enter takes ${first}.`, (count, first) => `${count} ${count === 1 ? "Vorschlag" : "Vorschläge"} darunter. Enter nimmt ${first}.`);
export const couldBe = both("What this could be", "Was das sein könnte");
export const notArrived = both("The answer didn’t arrive.", "Die Antwort kam nicht an.");
export const noSuchWord = both("No game and no word for this. Try another.", "Dafür gibt es weder ein Spiel noch ein Wort. Versuch ein anderes.");
export const looking = both("Looking …", "Suche läuft …");
export const likeSmall = both("like", "wie");
export const notDescribed = both("nobody has described its feel yet", "noch hat niemand beschrieben, wie es sich anfühlt");
export const allOfIt = both("all of it", "alles davon");
export const onlyGames = both("only games", "nur Spiele");
export const partOfIt = both("part of it", "ein Teil davon");
export const allBut = both((left: string[]) => `all but ${left.join(" ")}`, (left) => `alles außer ${left.join(" ")}`);

/** The games that were found. */
export const games = both("Games", "Spiele");
/** With hardly any that fit, the wall also has those that come closest, and nobody should take them for more. */
export const howMany = both((fit: number | null, isLess: boolean, searched: number) => {
  const all = `${inDigits(searched)} games`;
  if (fit === null) return all;
  if (fit === 0) return `None of ${all} has all of it. These come closest.`;
  return `${inDigits(fit)} of ${all} ${fit === 1 ? "fits" : "fit"}.${isLess ? " The others come closest." : ""}`;
}, (fit, isLess, searched) => {
  if (fit === null) return `${inDigits(searched)} Spiele`;
  if (fit === 0) return `Keins von ${inDigits(searched)} Spielen hat alles davon. Diese kommen am nächsten.`;
  return `${inDigits(fit)} von ${inDigits(searched)} Spielen ${fit === 1 ? "passt" : "passen"}.${isLess ? " Die anderen kommen am nächsten." : ""}`;
});
export const ownMissing = both("Your games didn’t arrive.", "Deine Spiele kamen nicht an.");
export const amongAll = both("Among all games", "Unter allen Spielen");
export const fromYear = both((year: number | null) => `from ${year}`, (year) => `von ${year}`);
export const notFor = both((platform: string | undefined) => `not for ${platform ?? "it"}`, (platform) => (platform ? `nicht für ${platform}` : "nicht dafür"));
export const butMissing = both(", but ", ", aber ");
export const maybe = both((word: string) => `maybe ${word}`, (word) => `vielleicht ${word}`);

/** The first games, before anybody asks for something. */
export const highScores = both("High scores", "Höchste Wertungen");
export const withScore = both((count: number) => `All ${inDigits(count)} games with a score`, (count) => `Alle ${inDigits(count)} Spiele mit Wertung`);
export const fromSide = both((side: "critics" | "both" | "players") => `from ${side === "both" ? "critics and players" : side}`, (side) => `von ${{ both: "Presse und Spielern", critics: "der Presse", players: "Spielern" }[side]}`);
export const justOut = both("Just out", "Gerade erschienen");
export const allNew = both("All new releases", "Alle neuen Spiele");
export const whoseNew = both("Whose scores count for new games", "Wessen Wertung bei neuen Spielen zählt");

/** What is found, for the line below the wall and for search engines. */
export const found = both({
  including: (all: string, names: string[]) => `${all}${names.length ? `, including ${names.join(", ")}` : ""}.`,
  showing: (shown: number, all: string) => `Showing ${shown} of ${all}.`,
  othersClose: " The others come closest.",
  theseClose: " These come closest.",
}, {
  including: (all, names) => `${all}${names.length ? `, darunter ${names.join(", ")}` : ""}.`,
  showing: (shown, all) => `${shown} von ${all.replace(/Spiele$/, "Spielen")}.`,
  othersClose: " Die anderen kommen am nächsten.",
  theseClose: " Diese kommen am nächsten.",
});
export const gamesByFeel = both("Games by feel", "Spiele nach Gefühl");
export const wordByFeel = both((word: string) => `${word}: games by feel`, (word) => `${word}: Spiele nach Gefühl`);
export const groupIs = both((some: string[], isMore: boolean) => `Games by what is in them and how they feel: ${some.join(", ")}${isMore ? " and more" : ""}.`, (some, isMore) => `Spiele nach dem, was in ihnen steckt und wie sie sich anfühlen: ${some.join(", ")}${isMore ? " und mehr" : ""}.`);
export const start = both(
  { title: "GoodPlay: find a game worth playing", is: "Search video games of all kinds, with one score from critics and players and where it comes from." },
  { title: "GoodPlay: finde ein Spiel, das sich lohnt", is: "Finde Videospiele aller Art, mit einer Wertung aus Presse und Spielern und woher sie kommt." },
);