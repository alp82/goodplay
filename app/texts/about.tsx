import type { ReactNode } from "react";
import { both } from "../../core/language.ts";
import { SIDES } from "../../core/catalog/query.ts";

/** "How the score works". */
export const about = both("How GoodPlay makes one score out of critics and players, which sources it takes, and when there is none.", "Wie GoodPlay aus Presse und Spielern eine Wertung macht, welche Quellen es nimmt und wann es keine gibt.");
export const below = both((points: number) => `Below ${points}`, (points) => `Unter ${points}`);
export const between = both((from: number, to: number) => `${from} to ${to}`, (from, to) => `${from} bis ${to}`);
export const andUp = both((points: number) => `${points} and up`, (points) => `Ab ${points}`);

export const twoSides = both("One score from two sides", "Eine Wertung aus zwei Seiten");
export const forExample = both("For example", "Zum Beispiel");
export const onLeft = both((points: number) => `Critics on the left: ${points}`, (points) => `Presse links: ${points}`);
export const onRight = both((points: number) => `Players on the right: ${points}`, (points) => `Spieler rechts: ${points}`);
export const middle = both((points: number) => `The score is the middle: ${points}`, (points) => `Die Wertung ist die Mitte: ${points}`);
export const fewVotes = both(
  "A few votes say little. So every source starts with some votes at the average of all games, and a game has to win them over.",
  "Wenige Stimmen sagen wenig. Darum beginnt jede Quelle mit ein paar Stimmen beim Durchschnitt aller Spiele, und ein Spiel muss sich davon erst absetzen.",
);
export const votesNeeded = both("Votes each source needs", "So viele Stimmen braucht jede Quelle");
export const columns = both(
  { source: "Source", least: "Votes to count at all", start: "Votes at the average to start with" },
  { source: "Quelle", least: "Stimmen, ab denen sie zählt", start: "Stimmen zum Start" },
);
export const sourceOf = both((title: string, side: "critics" | "players") => `${title} ${side}`, (title, side) => `${title}, ${SIDES[side]}`);
export const onSteam = both(
  "On Steam a review is positive or negative, and most are positive. So 95 percent there don't count as a rating of 95, but as one that as many games reach.",
  "Auf Steam ist eine Rezension positiv oder negativ, und die meisten sind positiv. Darum zählen 95 Prozent dort nicht als Wertung von 95, sondern als eine, die genauso viele Spiele erreichen.",
);

export const biggerCovers = both("Why some covers are bigger", "Warum manche Cover größer sind");
export const oneSide = both(
  "With only critics or only players a cover is one size smaller. Without a score it is the smallest, and that says nothing about the game.",
  "Nur mit Presse oder nur mit Spielern ist ein Cover eine Stufe kleiner. Ohne Wertung ist es am kleinsten, und das sagt nichts über das Spiel.",
);
export const playersGrow = both(
  (first: number[], last: number) => `Players give very high scores more often. For them alone covers grow at ${first.join(", ")} and ${last} points.`,
  (first, last) => `Spieler geben öfter sehr hohe Wertungen. Zählen nur sie, wachsen Cover bei ${first.join(", ")} und ${last} Punkten.`,
);

export const noScore = both("When there is no score", "Wann es keine Wertung gibt");
export const tooFew = both(
  "Most games have too few votes for one. If only critics or only players have spoken, we show their number and say whose it is.",
  "Die meisten Spiele haben dafür zu wenige Stimmen. Hat sich nur die Presse oder haben sich nur Spieler geäußert, zeigen wir deren Zahl und sagen, von wem sie ist.",
);
export const among = both(
  "Among the highest scores such a game stands where it would if the other side mostly agreed. Few votes put it a little further back.",
  "Bei den höchsten Wertungen steht so ein Spiel dort, wo es stünde, wenn die andere Seite weitgehend zustimmt. Bei wenigen Stimmen rückt es etwas nach hinten.",
);

export const sources = both("Our sources", "Unsere Quellen");
type Links = Record<"igdb" | "wikipedia" | "wikidata" | "steam", ReactNode>;
export const fromSources = both(({ igdb, wikipedia, wikidata, steam }: Links) => [
  <>Games, covers, critic averages and player ratings come from {igdb}. Critics of a port that came more than a year after the game don't count.</>,
  <>What single magazines and sites gave a game comes from {wikipedia} and {wikidata}. Our score takes their critics or IGDB's, whichever are more.</>,
  <>Review totals come from the Steam Web API by Valve: all languages and editions, without the periods that {steam} marks as off-topic, and also from people who didn't buy the game there. We never store a review or who wrote it.</>,
  <>The filter for ages goes by the age ratings that IGDB lists, such as USK, PEGI and ESRB, and by Steam's where a game has none.</>,
  <>Awards, and names, years and links that IGDB doesn't have, come from {wikidata}.</>,
  <>Steam data is provided as is and as available, with all faults and without warranties of any kind, and Valve is not liable for any damages from its use. Steam and the Steam logo are trademarks of Valve Corporation. GoodPlay is not affiliated with or endorsed by Valve, IGDB or any other of these sources.</>,
], ({ igdb, wikipedia, wikidata, steam }) => [
  <>Spiele, Cover, Durchschnitte der Presse und Bewertungen der Spieler kommen von {igdb}. Kritiken zu einer Portierung, die mehr als ein Jahr nach dem Spiel kam, zählen nicht.</>,
  <>Was einzelne Magazine und Seiten einem Spiel gegeben haben, kommt aus {wikipedia} und {wikidata}. Unsere Wertung nimmt deren Kritiken oder die von IGDB, je nachdem, wo es mehr sind.</>,
  <>Die Zahlen der Rezensionen kommen aus der Steam Web API von Valve: alle Sprachen und Editionen, ohne die Zeiträume, die {steam} als themenfremd markiert, und auch von Leuten, die das Spiel nicht dort gekauft haben. Wir speichern nie eine Rezension oder wer sie geschrieben hat.</>,
  <>Der Filter für das Alter richtet sich nach den Altersfreigaben, die bei IGDB stehen, etwa von USK, PEGI und ESRB, und wo ein Spiel keine hat, nach der von Steam.</>,
  <>Auszeichnungen sowie Namen, Jahre und Links, die IGDB nicht hat, kommen aus {wikidata}.</>,
  <>Die Daten von Steam werden so bereitgestellt, wie sie sind und wie sie verfügbar sind, mit allen Fehlern und ohne jede Gewähr. Valve haftet nicht für Schäden, die aus ihrer Nutzung entstehen. Steam und das Steam-Logo sind Marken der Valve Corporation. GoodPlay ist mit Valve, IGDB und den anderen Quellen nicht verbunden und wird von ihnen nicht unterstützt.</>,
]);
