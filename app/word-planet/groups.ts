import { AREA, type Area } from "../feel/areas.ts";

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
    "Feelings", "Horror", "Humor", "Party", "How it sounds", "Music styles",
  ]],
  ["action", [
    "Rhythm", "Sports", "Racing", "Vehicles", "Moving", "Controls", "Arcade", "Challenge", "Role-playing", "Powers", "Fighting", "Weapons", "Shooters",
    "Survival", "With others",
  ]],
  ["brains", [
    "Strategy", "Cards and boards", "Thinking", "Puzzles", "Detective work",
  ]],
  ["world", [
    "Exploring", "Pastimes", "In town", "Countries", "Past and future", "Nature", "Creatures", "All about", "Strange places", "Myths", "Kinds of world",
    "Based on", "Look", "Colors", "Seen from",
  ]],
  ["good", [
    "Good for", "How long", "Time and money", "Be warned",
  ]],
  ["story", [
    "Secrets and lies", "Adventures", "Magic and sci-fi", "Kinds of story", "Plot and cast", "How it is told", "Choices and endings", "Big themes",
    "People", "Who you are", "Hero or villain", "Your job",
  ]],
  ["building", [
    "Business", "City and empire", "Building", "Home and farm",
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

/** The heights at which the planet rests: the columns of words, the wheels of one group, an open tower, and its wall. */
export const [COLUMNS, WHEELS, OPEN, WALL] = [3, 5, 6, 8] as const;
