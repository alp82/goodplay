import { both } from "../language.ts";

export const PAGE_SIZE = 24;
/** Results beyond this many are not counted or paged through. A filter gets there faster. */
export const COUNT_LIMIT = 10_000;
export const LAST_PAGE = Math.ceil(COUNT_LIMIT / PAGE_SIZE);
const MAX_TEXT = 100;
/** More words than this leave hardly a game, and no title could say them. */
export const MOST_WORDS = 6;

export const SORTS = {
  relevance: both("Best match", "Passt am besten"),
  popular: both("Most popular", "Beliebteste"),
  best: both("Highest score", "Höchste Wertung"),
  newest: both("Newest releases", "Neueste"),
  name: "Name",
} as const;

export type Sort = keyof typeof SORTS;

/** Whose scores decide how big a cover is, what "highest" means and which games reach a lowest score. */
export const SIDES = { critics: both("Critics", "Presse"), both: both("Both", "Beide"), players: both("Players", "Spieler") } as const;

export type Side = keyof typeof SIDES;

/**
 * With whom somebody wants to play: the few wishes that people have, and not
 * everything that is known. The first words are for the menu, which stands in
 * a row with others on a phone. The second name the list.
 */
export const PLAY_MENU = {
  alone: both(["Alone", "To play alone"], ["Allein", "Für dich allein"]),
  "two-on-one-screen": both(["Two on one screen", "For two on one screen"], ["Zu zweit an einem Bildschirm", "Für zwei an einem Bildschirm"]),
  "four-on-one-screen": both(["Four on one screen", "For four on one screen"], ["Zu viert an einem Bildschirm", "Für vier an einem Bildschirm"]),
  "two-online": both(["Two online", "For two online"], ["Zu zweit online", "Für zwei online"]),
  "four-online": both(["Four online", "For four online"], ["Zu viert online", "Für vier online"]),
  "many-online": both(["Many others online", "With many others online"], ["Online mit vielen", "Online mit vielen anderen"]),
  "team-of-two-on-one-screen": both(["Team of two on one screen", "For a team of two on one screen"], ["Zweierteam, ein Bildschirm", "Für ein Zweierteam an einem Bildschirm"]),
  "team-of-four-on-one-screen": both(["Team of four on one screen", "For a team of four on one screen"], ["Viererteam, ein Bildschirm", "Für ein Viererteam an einem Bildschirm"]),
  "team-of-two-online": both(["Team of two online", "For a team of two online"], ["Zweierteam online", "Für ein Zweierteam online"]),
  "team-of-four-online": both(["Team of four online", "For a team of four online"], ["Viererteam online", "Für ein Viererteam online"]),
} satisfies Record<string, [menu: string, list: string]>;

/** Precise group sizes from a sentence also survive a link, without filling the menu. */
export const PLAYS = {
  ...PLAY_MENU,
  "5-online": both(["5 online", "For 5 online"], ["Zu fünft online", "Für 5 online"]),
  "6-online": both(["6 online", "For 6 online"], ["Zu sechst online", "Für 6 online"]),
  "7-online": both(["7 online", "For 7 online"], ["Zu siebt online", "Für 7 online"]),
  "8-online": both(["8 online", "For 8 online"], ["Zu acht online", "Für 8 online"]),
  "5-on-one-screen": both(["5 on one screen", "For 5 on one screen"], ["Zu fünft an einem Bildschirm", "Für 5 an einem Bildschirm"]),
  "6-on-one-screen": both(["6 on one screen", "For 6 on one screen"], ["Zu sechst an einem Bildschirm", "Für 6 an einem Bildschirm"]),
  "7-on-one-screen": both(["7 on one screen", "For 7 on one screen"], ["Zu siebt an einem Bildschirm", "Für 7 an einem Bildschirm"]),
  "8-on-one-screen": both(["8 on one screen", "For 8 on one screen"], ["Zu acht an einem Bildschirm", "Für 8 an einem Bildschirm"]),
} satisfies Record<string, [menu: string, list: string]>;

export type Play = keyof typeof PLAYS;

/** How old the youngest one who plays can be. The same steps are on the boxes. */
export const AGES = [3, 6, 12, 16];
/** From then on somebody may play everything. */
const GROWN_UP = 18;
export const ageText = both((age: number) => `For ${age}-year-olds`, (age) => `Für ${age}-Jährige`);

/** What the catalog page shows. Every part of it lives in the URL. */
export interface CatalogQuery {
  /** From a sentence. A known release whose earliest possible day is still ahead. */
  upcoming?: true;
  text: string;
  /** Slugs, so a link stays readable. */
  genre: string | null;
  theme: string | null;
  platform: string | null;
  from: number | null;
  to: number | null;
  /** The lowest score to show, 0 to 100. */
  score: number | null;
  play: Play | null;
  /** Only games that are known to be for somebody of this age. */
  age: number | null;
  /** What it has to feel like, as slugs of the words on the planet of words. A game has to have all of them. */
  words: string[] | null;
  /** Whatever else a sentence of the search by feel says, as it stands in its address: `like=17379&never=feel.fear`. */
  feel: string | null;
  /** Instead of the games that can be played that way, those of which nobody says so, and nobody the opposite. */
  perhaps: boolean;
  sort: Sort;
  page: number;
  erotic: boolean;
  side: Side;
}

/** Reads a query from the URL. Whatever makes no sense is left out rather than refused. */
export function readCatalogQuery(params: URLSearchParams, usual?: Sort): CatalogQuery {
  // Postgres can't take a null character, and no name has one.
  const get = (name: string) => params.get(name)?.replaceAll("\0", "") || null;
  const text = (get("q") ?? "").trim().slice(0, MAX_TEXT);
  const sort = params.get("sort");
  const play = readPlay(params);
  return {
    text,
    genre: get("genre"),
    theme: get("theme"),
    platform: get("platform"),
    ...(get("upcoming") === "1" && { upcoming: true }),
    from: whole(params.get("from"), 1950, 2100),
    to: whole(params.get("to"), 1950, 2100),
    score: whole(params.get("score"), 1, 100),
    play,
    age: whole(params.get("age"), 1, GROWN_UP - 1),
    words: readWords(params),
    feel: readFeeling(params),
    perhaps: params.get("perhaps") === "1" && canBeUnknown(play),
    sort: isSort(sort) && (sort !== "relevance" || text !== "") ? sort : usual ?? defaultSort(text),
    page: whole(params.get("page"), 1, LAST_PAGE) ?? 1,
    erotic: params.get("erotic") === "1",
    side: readSide(params),
  };
}

export function readPlay(params: URLSearchParams): Play | null {
  const play = params.get("play");
  return play !== null && Object.hasOwn(PLAYS, play) ? (play as Play) : null;
}

/** They stand in the address like words in a sentence: `words=coziness+farming`. */
function readWords(params: URLSearchParams): string[] | null {
  const words = [...new Set((params.get("words") ?? "").split(" "))].filter((word) => /^[a-z0-9][a-z0-9-]{0,80}$/.test(word)).slice(0, MOST_WORDS);
  return words.length > 0 ? words : null;
}

export const withWord = (words: string[] | null, word: string): string[] => [...(words ?? []).filter((other) => other !== word), word].slice(-MOST_WORDS);
export function withoutWord(words: string[] | null, word: string): string[] | null {
  const rest = (words ?? []).filter((other) => other !== word);
  return rest.length > 0 ? rest : null;
}

const [MOST_LIKE, MOST_WISHES] = [3, 12];
const FEELINGS = new Set(["lots", "more", "less", "never"]);
/** The search by feel reads the same names. */
function readFeeling(params: URLSearchParams): string | null {
  const said = [...params];
  const like = said.filter(([name, value]) => name === "like" && /^[1-9]\d{0,8}$/.test(value)).slice(0, MOST_LIKE);
  const wishes = said.filter(([name, value]) => FEELINGS.has(name) && /^[a-z][a-z0-9_]*(?:\.[a-z][a-z0-9_]*){1,2}$/.test(value)).slice(0, MOST_WISHES);
  return like.length + wishes.length > 0 ? String(new URLSearchParams([...like, ...wishes])) : null;
}

/** IGDB has a word of its own for one online world with many others, so a game without it has none. */
export const canBeUnknown = (play: Play | null): boolean => play !== null && play !== "many-online";

/** The side someone picked. It stands in the address of every page with a wall. */
export function readSide(params: URLSearchParams): Side {
  const side = params.get("side");
  return side !== null && Object.hasOwn(SIDES, side) ? (side as Side) : "both";
}

/** The same address with another side. "Both" is the usual one, so it isn't written. */
export function withSide(address: string, side: Side): string {
  const [path, search] = address.split("?", 2) as [string, string?];
  const params = new URLSearchParams(search);
  if (side === "both") params.delete("side");
  else params.set("side", side);
  return params.size > 0 ? `${path}?${params}` : path;
}

/** Writes a query as URL parameters, leaving out what is the default anyway. */
export function writeCatalogQuery(query: CatalogQuery): URLSearchParams {
  const params = new URLSearchParams();
  if (query.text) params.set("q", query.text);
  for (const name of ["play", "age", "genre", "theme", "platform", "from", "to", "score"] as const) {
    if (query[name] !== null) params.set(name, String(query[name]));
  }
  if (query.upcoming) params.set("upcoming", "1");
  if (query.words) params.set("words", query.words.join(" "));
  for (const [name, value] of new URLSearchParams(query.feel ?? "")) params.append(name, value);
  if (query.perhaps) params.set("perhaps", "1");
  if (query.sort !== defaultSort(query.text)) params.set("sort", query.sort);
  if (query.erotic) params.set("erotic", "1");
  if (query.side !== "both") params.set("side", query.side);
  if (query.page > 1) params.set("page", String(query.page));
  return params;
}

/** The first page of a query with something else in it. Without a text nothing can be sorted by how well it fits. */
export function changed(query: CatalogQuery, change: Partial<CatalogQuery>): CatalogQuery {
  const next = { ...query, page: 1, ...change };
  const isUsual = query.sort === defaultSort(query.text) && change.sort === undefined;
  return { ...next, sort: isUsual || (next.sort === "relevance" && next.text === "") ? defaultSort(next.text) : next.sort, perhaps: next.play === query.play && next.perhaps };
}

/** Whether somebody looks for certain games. Another order alone finds all of them. */
export const looksFor = ({ upcoming, text, genre, theme, platform, from, to, score, play, age, words, feel }: CatalogQuery): boolean => !!upcoming || text !== "" || [genre, theme, platform, from, to, score, play, age, words, feel].some((filter) => filter !== null);

export function catalogPath(query: CatalogQuery): string {
  const params = writeCatalogQuery(query).toString();
  return params ? `/games?${params}` : "/games";
}

function defaultSort(text: string): Sort {
  return text ? "relevance" : "popular";
}

function isSort(value: string | null): value is Sort {
  return value !== null && Object.hasOwn(SORTS, value);
}

function whole(value: string | null, low: number, high: number): number | null {
  if (!value || !/^\d+$/.test(value)) return null;
  const number = Number(value);
  return number >= low && number <= high ? number : null;
}
