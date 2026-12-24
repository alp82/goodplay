import { AREA, type Area } from "../feel/areas.ts";
import { HOME } from "../feel/path.ts";

/** One of the six areas, or "good" for what belongs to none of them and says what a game is good for. */
export type Place = Area | "good";
export const PLACES: Place[] = ["mood", "action", "brains", "building", "story", "world", "good"];
export const LOOK: Record<Place, { name: string; color: string; sign: string }> = {
  ...AREA,
  good: { name: "For when", color: "#ffffff", sign: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 7.500V12l3 2" },
};

/** The groups of each area as they lie around the planet. Their words are in `words.ts`, which is much larger and comes only where somebody needs them. */
export const GROUPS: [area: Place, names: string[]][] = [
  ["mood", [
    "Feelings", "Humor", "Company", "Party and horror", "Music", "Sound", "Fear",
  ]],
  ["action", [
    "Powers", "Weapons", "Fighting", "Survival", "Getting stronger", "Controls", "Moving", "Action games", "With others", "Vehicles", "Sports",
    "Rounds", "Challenge",
  ]],
  ["brains", [
    "Your own way", "Commanding", "Know-how", "Cards and boards", "Thinking", "Thinking games", "Puzzles",
  ]],
  ["world", [
    "Places", "Things", "Weather", "Open worlds", "Pastimes", "Times", "Creatures", "Myths", "Countries", "Made of", "Seen from", "Look", "Worlds",
    "Based on", "Exploring",
  ]],
  ["good", [
    "Be warned", "Fears", "Good for", "How long", "Tonight",
  ]],
  ["story", [
    "Choices", "People", "About", "You are", "Telling", "Kinds of story", "Events", "Ending", "Story games",
  ]],
  ["building", [
    "Growth", "In charge of", "Building games", "Building", "Making",
  ]],
];

/** What stands in an address for something that people read: "“one more go”" is `one-more-go`. */
export const slugOf = (text: string): string =>
  text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f’'“”"]/g, "").replaceAll("&", " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** The first part of a group's address, `/feel/words/feelings`. A group and a word can have the same name. */
export const GROUP = "words";
export const groupPath = (name: string): string => `/feel/${GROUP}/${slugOf(name)}`;
/** The address of a word, or of the games that two of them have in common. */
export const wordPath = (slugs: string[]): string => `/feel/${slugs.join("/")}`;
/** Whether a word is open at an address of the planet: all of it and a group have none. */
export const isWord = (path: string): boolean => path !== HOME && !path.startsWith(groupPath(""));

/** The heights at which the planet rests: the columns of words, the wheels of one group, an open tower, and its wall. */
export const [COLUMNS, WHEELS, OPEN, WALL] = [3, 5, 6, 8] as const;
