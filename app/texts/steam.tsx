import type { ReactNode } from "react";
import { both, inDigits } from "../../core/language.ts";

/** Games from Steam, and what stands there when nothing comes. */
/** "Your games didn’t arrive." What it is is always several of something. */
export const notArrived = both((what: ReactNode) => <>{what} didn’t arrive.{" "}</>, (what) => <>{what} kamen nicht an.{" "}</>);
export const moreGames = both("More games", "Mehr Spiele");
/** Steam. */
export const steam = both({
  private: "Your Steam games look private.",
  empty: "Steam showed no games.",
  hidden: "Steam showed no hours played.",
  unmatched: "We couldn’t find those games here.",
  offline: "Steam didn’t answer. Try again later.",
  cancelled: "No games imported from Steam.",
  busy: "Please try Steam again later.",
  changed: "The catalog changed. Reload this page.",
}, {
  private: "Deine Steam-Spiele sind wohl privat.",
  empty: "Steam hat keine Spiele gezeigt.",
  hidden: "Steam hat keine Spielzeit gezeigt.",
  unmatched: "Diese Spiele haben wir hier nicht gefunden.",
  offline: "Steam hat nicht geantwortet. Versuch es später noch mal.",
  cancelled: "Keine Spiele von Steam importiert.",
  busy: "Versuch es später noch mal mit Steam.",
  changed: "Der Katalog ist neu. Lade die Seite neu.",
});
export const connectSteamLabel = both("Connect Steam to import my games", "Steam verbinden und meine Spiele importieren");
export const connectSteamTitle = both("Save played games, hours and import date in Your games", "Speichert gespielte Spiele, Stunden und das Datum in „Deine Spiele“");
export const connectSteam = both("Connect Steam", "Steam verbinden");
export const importMine = both("Import my games", "Spiele importieren");
export const hours = both((minutes: number) => (minutes < 60 ? "<1 h" : `${inDigits(Math.floor(minutes / 60))} h`), (minutes) => (minutes < 60 ? "<1 Std." : `${inDigits(Math.floor(minutes / 60))} Std.`));
export const hoursOn = both("Hours played on ", "Spielzeit von ");
export const hoursFrom = both("Hours from Valve’s Steam Web API, as provided and without warranty", "Stunden aus der Steam Web API von Valve, unverändert und ohne Gewähr");
export const otherGames = both("Other games", "Andere Spiele");
export const firstGames = both("First games", "Erste Spiele");
export const usualGames = both("Usual games", "Übliche Spiele");
export const cancel = both("Cancel", "Abbrechen");
export const importing = both("Importing your Steam games …", "Deine Steam-Spiele werden importiert …");
export const savesPlayed = both("Saves played games, hours and import date in Your games.", "Speichert gespielte Spiele, Stunden und das Datum in „Deine Spiele“.");
