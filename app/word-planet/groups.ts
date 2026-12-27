import { both, named, nameIn } from "../../core/language.ts";
import { AREA, type Area } from "../feel/areas.ts";

/** One of the six areas, or "good" for what belongs to none of them and says what a game is good for. */
export type Place = Area | "good";
export const PLACES: Place[] = ["mood", "action", "brains", "building", "story", "world", "good"];
export const LOOK: Record<Place, { name: string; color: string; sign: string }> = {
  ...AREA,
  good: { name: both("For when", "Wofür"), color: "#ffffff", sign: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 7.500V12l3 2" },
};

/** The groups of each area as they lie around the planet. Their words are in `words.ts`, which is much larger and comes only where somebody needs them. */
const ALL: [area: Place, names: string[]][] = named([
  ["mood", [
    "Feelings / Gefühle", "Horror / Horror", "Humor / Humor", "Party / Party", "How it sounds / Klang", "Music styles / Musikrichtungen",
  ]],
  ["action", [
    "Rhythm / Rhythmus", "Sports / Sport", "Racing / Rennen", "Vehicles / Fahrzeuge", "Moving / Bewegung", "Controls / Steuerung", "Arcade / Arcade", "Challenge / Herausforderung",
    "Role-playing / Rollenspiel", "Powers / Fähigkeiten", "Fighting / Kämpfen", "Weapons / Waffen", "Shooters / Shooter", "Survival / Überleben", "With others / Mit anderen",
  ]],
  ["brains", [
    "Strategy / Strategie", "Cards and boards / Karten- und Brettspiele", "Thinking / Nachdenken", "Puzzles / Rätsel", "Detective work / Detektivarbeit",
  ]],
  ["world", [
    "Exploring / Erkunden", "Pastimes / Zeitvertreib", "In town / In der Stadt", "Countries / Länder", "Past and future / Früher und später", "Nature / Natur", "Creatures / Wesen",
    "All about / Alles über", "Strange places / Seltsame Orte", "Myths / Mythen", "Kinds of world / Welten", "Based on / Vorlage", "Look / Grafikstil", "Colors / Farben", "Seen from / Blickwinkel",
  ]],
  ["good", [
    "Good for / Gut für", "How long / Wie lange", "Time and money / Zeit und Geld", "Be warned / Vorsicht",
  ]],
  ["story", [
    "Secrets and lies / Geheimnisse und Lügen", "Adventures / Abenteuer", "Magic and sci-fi / Magie und Sci-Fi", "Kinds of story / Geschichten", "Plot and cast / Handlung und Figuren",
    "How it is told / Erzählweise", "Choices and endings / Entscheidung und Ende", "Big themes / Große Themen", "People / Beziehungen", "Who you are / Wer du bist",
    "Hero or villain / Held oder Schurke", "Your job / Dein Job",
  ]],
  ["building", [
    "Business / Wirtschaft", "City and empire / Stadt und Reich", "Building / Bauen", "Home and farm / Haus und Hof",
  ]],
]);
export interface GroupName {
  name: string;
  /** Its English name, which its address and its files have in every language. */
  en: string;
}
export const GROUPS: [area: Place, groups: GroupName[]][] = ALL.map(([area, names]) => [area, names.map(nameIn).map(({ en, text }) => ({ en, name: text }))]);

/** What stands in an address for something that people read: "“one more go”" is `one-more-go`. */
export const slugOf = (text: string): string =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’'“”"]/g, "").replaceAll("&", " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The first part of a group's address, `/feel/words/feelings`. A group and a word can have the same name. */
export const GROUP = "words";
export const groupPath = (en: string): string => `/feel/${GROUP}/${slugOf(en)}`;
/** The address of a word, or of the games that two of them have in common. */
export const wordPath = (slugs: string[]): string => `/feel/${slugs.join("/")}`;

/** The heights at which the planet rests: the columns of words, the wheels of one group, an open tower, and its wall. */
export const [COLUMNS, WHEELS, OPEN, WALL] = [3, 5, 6, 8] as const;
