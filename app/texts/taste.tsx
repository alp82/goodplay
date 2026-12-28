import type { ReactNode } from "react";
import type { Verdict } from "../../core/taste/verdicts.ts";
import { both, inDigits } from "../../core/language.ts";

/** "For you", and what somebody says about games. */
export const VIEWS = both({ games: "Games for you", want: "Want to play", rated: "Your games" }, { games: "Spiele für dich", want: "Will ich spielen", rated: "Deine Spiele" });
export const yourGames = both("Your games", "Deine Spiele");
export const forYouIs = both("Say what you think of a few games you have played, and GoodPlay finds the ones for you.", "Sag, wie du ein paar Spiele fandest, und GoodPlay findet die, die zu dir passen.");
export const needsScript = both("Games for you need JavaScript", "Spiele für dich brauchen JavaScript");
export const gamesByFeel = both("Games by feel", "Spiele nach Gefühl");
export const gettingGames = both("Getting your games …", "Deine Spiele werden geladen …");
export const seeAll = both("See all", "Alle ansehen");
export const whatToShow = both("What to show", "Was zu sehen ist");
export const nothingDescribed = both("Nobody has described these games yet", "Diese Spiele hat noch niemand beschrieben");

export const QUESTIONS: Record<Verdict, string> = both({
  loved: "What have you loved?",
  fine: "What was just fine?",
  no: "What wasn’t for you?",
  want: "What do you want to play?",
}, {
  loved: "Was liebst du?",
  fine: "Was war okay?",
  no: "Was war nichts?",
  want: "Was willst du spielen?",
});
export const tapSays = both("What a tap on a cover says", "Was ein Tipp auf ein Cover sagt");
export const toSayAbout = both("Games to say something about", "Spiele, zu denen du was sagen kannst");
export const nextGames = both("The next games", "Die nächsten Spiele");
export const shelf = both((loved: number, enough: number) => `${loved} of ${enough} games you loved`, (loved, enough) => `${loved} von ${enough} Spielen, die du liebst`);
export const notDescribed = both("Nobody has described it yet", "Das hat noch niemand beschrieben");
export const gamesLoved = both("Games you loved", "Spiele, die du liebst");
export const theNames = both("The names", "Die Namen");
export const theGames = both("The games", "Die Spiele");

export const addAnother = both("Add another game", "Noch ein Spiel hinzufügen");
export const addGame = both("Add a game", "Spiel hinzufügen");
export const nameOfGame = both("The name of a game", "Der Name eines Spiels");
export const gamesBelow = both((count: number, first: string) => `${count} ${count === 1 ? "game" : "games"} below. Enter takes ${first}.`, (count, first) => `${count} ${count === 1 ? "Spiel" : "Spiele"} darunter. Enter nimmt ${first}.`);
export const youSaid = both((word: string) => `you said: ${word.toLowerCase()}`, (word) => `du hast gesagt: ${word}`);
export const notYet = both("nobody has described it yet", "das hat noch niemand beschrieben");
export const noSuchGame = both("No game with this name.", "Kein Spiel mit diesem Namen.");
export const looking = both("Looking …", "Suche läuft …");
export const steamGames = both("Steam games", "Deine Steam-Spiele");

export const findsForYou = both((missing: string) => `${missing}, and GoodPlay finds games for you`, (missing) => `${missing}, und GoodPlay findet Spiele für dich`);
export const pickGames = both("Pick games", "Spiele auswählen");
export const nothingHere = both("Nothing here for you", "Hier ist nichts für dich dabei");
export const surprise = both("Surprise", "Überraschung");
export const nothingSaved = both("Nothing saved yet", "Noch nichts gemerkt");
export const showNew = both("Show new games", "Neue Spiele zeigen");
export const whatYouLove = both("What you love", "Was du liebst");
export const showAll = both("Show all games", "Alle Spiele zeigen");
/** The part in `long` goes away where there is little room. */
export const rateMoreShort = both((long: (text: string) => ReactNode) => <>Rate more {long("games")}</>, (long) => <>Mehr {long("Spiele ")}bewerten</>);
export const rateMore = both("Rate more games", "Mehr Spiele bewerten");
export const undoWhat = both((word: string, about: string) => `Undo: ${word}, ${about}`, (word, about) => `Rückgängig: ${word}, ${about}`);
export const countsAgain = both("Counts again", "Zählt wieder");
export const countsNoLonger = both("No longer counts", "Zählt nicht mehr");
export const fromSteam = both("From Steam", "Von Steam");
export const imported = both("Imported", "Importiert");
export const removeSteam = both("Remove Steam games", "Steam-Spiele entfernen");
export const allListed = both("All your Steam games are already on your list.", "Alle deine Steam-Spiele stehen schon auf deiner Liste.");
/** For somebody whose games are only in this browser. */
export const saveGames = both("Save your games", "Deine Spiele sichern");
export const onlyHere = both((games: ReactNode) => <>Your {games} are only in this browser.</>, (games) => <>Deine {games} sind nur in diesem Browser.</>);
export const saveThem = both("Save them", "Sichern");
export const settings = both("Settings", "Einstellungen");
export const steamSettings = both("Steam & settings", "Steam & Einstellungen");
export const language = both("Language", "Sprache");
export const where = both("Where do you play?", "Worauf spielst du?");
export const skipSetup = both("Skip", "Überspringen");
export const done = both("Done", "Fertig");

export const mostPlayed = both("Most played", "Meistgespielt");
export const leastPlayed = both("Least played", "Am wenigsten gespielt");
export const newestFirst = both("Recently added", "Zuletzt hinzugefügt");
export const steamOptions = both("Steam import options", "Optionen für den Steam-Import");
export const confirmSteam = both(
  (count: number) => `Remove ${inDigits(count)} imported ${count === 1 ? "game" : "games"} from GoodPlay?`,
  (count) => `${inDigits(count)} ${count === 1 ? "importiertes Spiel" : "importierte Spiele"} aus GoodPlay entfernen?`,
);
export const keepsRatings = both("Your ratings stay. Reconnect Steam anytime.", "Deine Bewertungen bleiben. Steam lässt sich jederzeit wieder verbinden.");

export const platformCount = both((n: number) => `${inDigits(n)} platforms`, (n: number) => `${inDigits(n)} Plattformen`);
export const clearPlatforms = both("Clear", "Zurücksetzen");
export const findPlatform = both("Find a platform", "Plattform suchen");
export const noPlatform = both("No platform found", "Keine Plattform gefunden");
