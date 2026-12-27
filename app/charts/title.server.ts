import type { FilterOptions } from "../../core/catalog/overview.ts";
import { ageText, type CatalogQuery, PLAYS, type Sort } from "../../core/catalog/query.ts";
import { nameOf } from "../components/chosen.ts";
import { type Labels, readMix, sentence } from "../feel/query.ts";
import { traitName } from "../feel/names.server.ts";
import { WORDS } from "../feel/words.ts";
import type { ChosenWord, Part } from "./title.ts";
import { both, inQuotes, LANGUAGE } from "../../core/language.ts";
import { playSaid, yearsSaid } from "../texts/sentence.ts";
import { type Word, wordAt, wordCalled } from "../word-planet/words.ts";

/** Words that stand before "games", with what they say there. */
const BEFORE: Record<string, string> = {
  coziness: "cozy", calm: "calm", horror: "horror", fear: "scary", humor: "funny", romance: "romantic", melancholy: "melancholy", bleakness: "bleak", loneliness: "lonely", tension: "tense", playfulness: "playful",
  cheer: "cheerful", nostalgia: "nostalgic", satire: "satirical", difficulty: "hard", "a fast pace": "fast", "open world": "open-world", sandbox: "sandbox", cuteness: "cute", minimalism: "minimalist", "retro look": "retro",
  anime: "anime", gothic: "gothic", trippiness: "trippy", "2D worlds": "2D", "in pixel art": "pixel art", "first-person view": "first-person", realism: "realistic", military: "military", violence: "violent", gore: "gory",
  mystery: "mystery", cyberpunk: "cyberpunk", dystopia: "dystopian", "dark fantasy": "dark fantasy", "epic fantasy": "epic fantasy", "folk horror": "folk horror", "body horror": "body horror", "gothic horror": "gothic horror",
  "cosmic horror": "cosmic horror", "all in text": "text-only", "in black and white": "black and white",
};
/** Words that are kinds of games. "Farming sims" need no other word for games, and "tower defense" does. */
const isKind = ({ address }: Word): boolean => address.startsWith("kind.names.");
/** And those that say what a game is about. */
const ABOUT = new Set(["any.queer", "any.love", "any.war", "any.mental_health", "any.spies"]);
const isAbout = ({ address }: Word): boolean => address.startsWith("theme.") || ABOUT.has(address);
const NOT_A_KIND: Record<string, string> = {
  "horror without weapons": "with horror without weapons", "one hunts, all run": "where one hunts and all run", "one against thousands": "for one against thousands", "co-op chaos": "with co-op chaos", workouts: "for a workout", "music makers": "to make music with",
  hangouts: "with hangouts", collections: "with collections", "games to learn from": "to learn from", "games by players": "by players",
};
const ONE_OF: Record<string, string> = { "hidden objects": "hidden object", "falling blocks": "falling block", "arcade sports": "arcade sports", "extreme sports": "extreme sports", "realistic sports": "realistic sports", "hack and slash": "hack and slash" };
/** Words that need another beginning than "with". */
const OWN: Record<string, string> = { building: "to build things in", today: "set today", "breaking the fourth wall": "that break the fourth wall", "war": "about war", "the Bible": "from the Bible" };
/** What begins like this goes on from "games" by itself: "games in a castle", "games as a spy". */
const GOES_ON = /^(?:with|in|as|for|on|under|near|among|above|by|from|through|where|seen|scrolling|told|made|drawn|filmed|like|all|at|to|stranded|trapped|without|done|about|once|close) /;

type Role = { as: "before" | "kind" | "after" | "with"; text: string };
function roleOf(word: Word): Role {
  const { text } = word;
  const before = BEFORE[text];
  if (before) return { as: "before", text: before };
  const own = OWN[text] ?? NOT_A_KIND[text];
  if (own) return { as: "after", text: own };
  if (isKind(word)) return /s$/i.test(text) && !ONE_OF[text] ? { as: "kind", text } : { as: "before", text: ONE_OF[text] ?? text };
  if (isAbout(word)) return { as: "after", text: `about ${text}` };
  return GOES_ON.test(text) || text === "stranded" ? { as: "after", text } : { as: "with", text };
}

const said = (...texts: (string | false | null)[]): Part[][] => texts.flatMap((text) => (text ? [[{ text }]] : []));

const FIRST: Record<Sort, string> = both(
  { best: "The best", popular: "The most popular", newest: "The newest", name: "All", relevance: "All" },
  { best: "Die besten", popular: "Die beliebtesten", newest: "Die neuesten", name: "Alle", relevance: "Alle" },
);
/** What a genre's games are called in German. One that isn't here is "Spiele", with the genre behind it. */
const GERMAN_GENRES: Record<string, string> = both({}, {
  "point-and-click": "Point-and-Click-Spiele", fighting: "Kampfspiele", shooter: "Shooter", music: "Musikspiele", platform: "Jump ’n’ Runs", puzzle: "Rätselspiele", racing: "Rennspiele", "real-time-strategy-rts": "Echtzeitstrategiespiele",
  "role-playing-rpg": "Rollenspiele", simulator: "Simulationen", sport: "Sportspiele", strategy: "Strategiespiele", "turn-based-strategy-tbs": "Rundenstrategiespiele", tactical: "Taktikspiele",
  "hack-and-slash-beat-em-up": "Hack-and-Slash-Spiele", "quiz-trivia": "Quizspiele", pinball: "Flipperspiele", adventure: "Adventures", indie: "Indie-Spiele", arcade: "Arcade-Spiele", "visual-novel": "Visual Novels",
  "card-and-board-game": "Karten- und Brettspiele", moba: "MOBAs",
});
/** What stands before those for a theme. */
const GERMAN_THEMES: Record<string, string> = both({}, {
  action: "Action", fantasy: "Fantasy", "science-fiction": "Science-Fiction", horror: "Horror", thriller: "Thriller", survival: "Survival", historical: "Geschichts", stealth: "Stealth", comedy: "Comedy", business: "Wirtschafts", drama: "Drama",
  "non-fiction": "Doku", sandbox: "Sandbox", educational: "Lern", kids: "Kinder", "open-world": "Open-World", warfare: "Kriegs", party: "Party", "4x-explore-expand-exploit-and-exterminate": "4X", erotic: "Erotik", mystery: "Mystery", romance: "Romantik",
});

const shown = ({ slug, address, text, area }: Word): ChosenWord => ({ slug, address, text, area });
export const chosenWords = (slugs: string[] | null): ChosenWord[] =>
  (slugs ?? []).flatMap((slug) => {
    const word = wordCalled(slug);
    return word ? [shown(word)] : [];
  });

/** What the sentence of a search by feel says after "games": "like The Legend of Zelda, but less fear". In German one without a game only lists its words. */
export function feelingOf(feel: string | null, names: ReadonlyMap<number, string>): string {
  if (!feel) return "";
  const mix = readMix(new URLSearchParams(feel));
  const labels: Labels = Object.fromEntries(mix.wishes.flatMap(({ key }) => (WORDS.has(key) ? [] : [[key, wordAt(key)?.text ?? traitName(key, key.slice(key.lastIndexOf(".") + 1).replaceAll("_", " "))]])));
  const like = mix.like.flatMap((id) => names.get(id) ?? []);
  const says = sentence(mix, like, labels);
  if (says === "") return "";
  const small = `${says.charAt(0).toLowerCase()}${says.slice(1)}`;
  return both(like.length > 0 ? small : `with ${small}`, like.length > 0 ? small : sentence(mix, [], labels, false));
}

/** Everything that somebody has chosen as one sentence: "The best cozy games of 2020 on Nintendo Switch with farming". `feeling` is what `feelingOf` says. */
function englishTitle(query: CatalogQuery, options: FilterOptions, feeling = ""): Part[] {
  const { genre, theme, platform, from, to, play, age, perhaps, text, score } = query;
  const words = (query.words ?? []).flatMap((slug) => wordCalled(slug) ?? []).map((word) => ({ ...roleOf(word), word: shown(word) }));
  const some = (as: Role["as"]) => words.filter((one) => one.as === as).map(({ text: says, word }): Part => ({ text: says, word }));
  const [kind, ...otherKinds] = some("kind");
  const terms = [theme && nameOf(options.themes, theme), genre && nameOf(options.genres, genre)].filter(Boolean).join(" ").toLowerCase();
  const between = (parts: Part[]): Part[] => parts.flatMap((part, at) => (at === 0 ? [part] : [{ text: at === parts.length - 1 ? " and " : ", " }, part]));
  const phrases: Part[][] = [
    [{ text: FIRST[query.sort] }],
    ...some("before").map((part) => [part]),
    ...(terms ? [[{ text: terms }]] : []),
    [kind ?? { text: "games" }],
    ...(otherKinds.length > 0 ? [[{ text: "that are also " }, ...between(otherKinds)]] : []),
    ...said(
      text && `for “${text}”`,
      from === null ? to !== null && `until ${to}` : to === null ? `since ${from}` : from === to ? `of ${from}` : `from ${from} to ${to}`,
      platform && `on ${nameOf(options.platforms, platform)}`,
      play && (perhaps ? "perhaps " : "") + PLAYS[play][1].charAt(0).toLowerCase() + PLAYS[play][1].slice(1),
      age !== null && playSaid(ageText(age)),
    ),
    ...some("after").map((part) => [part]),
    ...(some("with").length > 0 ? [[{ text: "with " }, ...between(some("with"))]] : []),
    ...said(feeling, score !== null && `that have ${score} and up`, query.sort === "name" && "from A to Z"),
  ];
  return phrases.flatMap((phrase, at) => (at === 0 ? phrase : [{ text: " " }, ...phrase]));
}

/** "Horror-Adventures", and what has no such word yet: "Spiele mit Quiz". */
function germanGames(genre: string | null | undefined, theme: string | null | undefined, options: FilterOptions): { games: string; besides: string } {
  const [kind, before] = [genre && GERMAN_GENRES[genre], theme && GERMAN_THEMES[theme]];
  const besides = [theme && !before && nameOf(options.themes, theme), genre && !kind && nameOf(options.genres, genre)].filter(Boolean).join(" und ");
  return { games: before ? `${before}-${kind || "Spiele"}` : kind || "Spiele", besides };
}

/** What goes on from "Spiele" by itself: "Spiele mit Drohnen", "Spiele in Japan". "Auf Drachen fliegen" doesn't. */
const GOES_ON_IN_GERMAN = /^(?:mit|in|im|an|am|auf|aus|als|bei|für|zum|nach|unter|über|vor|von|vom|durch|zwischen|hinter|ohne|wie|erzählt|voller|gestrandet|unterwegs|schräg|senkrecht|ganz aus)(?: |$)/;
const IS_VERB = /^[^,]* (?!ge)\p{Ll}+en$|durch$/u;
const goesOn = ({ address, text }: Word): boolean => !WORDS.get(address)?.byDegree && GOES_ON_IN_GERMAN.test(text) && (text.startsWith("mit ") || !IS_VERB.test(text));
/** Kinds of games that can take the place of "Spiele". One that begins with an adjective would need another ending there. */
const MANY = /^[\p{Lu}\d].*(?:[Ss]piele|likes|RPGs|MOBAs|[Ss]hooter|[Ss]ims|Novels|[Aa]dventures|[Ss]imulatoren|[Ss]imulationen|[Pp]lattformer|vanias|[Rr]ätsel|Rooms|Runner|Crawler|Klassiker|Racer|Battler|Deckbuilder|Nonogramme|Spiele von Spielern|Spiele zum Ausrasten)$/u;

/** Words behind each other, so that each of them can be pressed. */
const listed = (parts: Part[], last = " und "): Part[] => parts.flatMap((part, at) => (at === 0 ? [part] : [{ text: at === parts.length - 1 ? last : ", " }, part]));

/**
 * The same in German. There a word before "Spiele" and one behind "mit" would
 * need endings, so whatever doesn't go on by itself stands behind a colon as it
 * is: "Die besten Spiele aus 2020 mit Drohnen: Gemütlichkeit und Bauen".
 */
function germanTitle(query: CatalogQuery, options: FilterOptions, feeling = ""): Part[] {
  const { genre, theme, platform, play, age, perhaps, text, score } = query;
  const words = (query.words ?? []).flatMap((slug) => wordCalled(slug) ?? []);
  const { games, besides } = germanGames(genre, theme, options);
  const kind = genre || theme ? undefined : words.find((word) => (isKind(word) || word.address === "any.fighting_game") && MANY.test(word.text));
  const partOf = (word: Word): Part => ({ text: word.text, word: shown(word) });
  const [going, others] = [true, false].map((goes) => words.filter((word) => word !== kind && goesOn(word) === goes).map(partOf)) as [Part[], Part[]];
  const isLike = query.feel !== null && readMix(new URLSearchParams(query.feel)).like.length > 0;
  const phrases: Part[][] = [
    ...said(FIRST[query.sort]), [kind ? partOf(kind) : { text: games }],
    ...said(
      besides && `mit ${besides}`, text && `zu ${inQuotes(text)}`, yearsSaid(query.from, query.to), platform && `für ${nameOf(options.platforms, platform)}`,
      play && `${perhaps ? "vielleicht " : ""}${playSaid(PLAYS[play][1])}`,
      age !== null && playSaid(ageText(age)),
    ),
    ...[listed(going)].filter((parts) => parts.length > 0),
    ...said(score !== null && `ab ${score} Punkten`, isLike && feeling, query.sort === "name" && "von A bis Z"),
  ];
  if (feeling && !isLike) others.push({ text: feeling });
  const behind = listed(others, feeling.includes(" und ") ? ", " : " und ");
  const title = phrases.flatMap((phrase, at) => (at === 0 ? phrase : [{ text: " " }, ...phrase]));
  // The colon belongs to the word before it. Alone it could begin a line.
  return behind.length === 0 ? title : [...title.with(-1, { ...title.at(-1)!, text: `${title.at(-1)!.text}:` }), { text: " " }, ...behind];
}

export const titleOf = LANGUAGE === "de" ? germanTitle : englishTitle;
