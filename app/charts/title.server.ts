import type { FilterOptions } from "../../core/catalog/overview.ts";
import { type CatalogQuery, PLAYS, type Sort } from "../../core/catalog/query.ts";
import { nameOf } from "../components/chosen.ts";
import { type Labels, readMix, sentence } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";
import { LANDS, type Word, wordAt, wordCalled } from "../word-planet/words.ts";

/** A word that somebody has chosen, as a page shows it. */
export interface ChosenWord {
  slug: string;
  text: string;
  area: Word["area"];
}
/** A part of a title. One that says a chosen word takes it back when it is pressed. */
export interface Part {
  text: string;
  word?: ChosenWord;
}

/** Words that stand before "games", with what they say there. */
const BEFORE: Record<string, string> = {
  coziness: "cozy", calm: "calm", horror: "horror", fear: "scary", humor: "funny", romance: "romantic", melancholy: "melancholy", bleakness: "bleak", loneliness: "lonely", tension: "tense", playfulness: "playful",
  cheer: "cheerful", nostalgia: "nostalgic", satire: "satirical", difficulty: "hard", "a fast pace": "fast", "open world": "open-world", sandbox: "sandbox", cuteness: "cute", minimalism: "minimalist", "retro look": "retro",
  anime: "anime", gothic: "gothic", trippiness: "trippy", "2D worlds": "2D", "in pixel art": "pixel art", "first-person view": "first-person", realism: "realistic", military: "military", violence: "violent", gore: "gory",
  mystery: "mystery", cyberpunk: "cyberpunk", dystopia: "dystopian", "dark fantasy": "dark fantasy", "epic fantasy": "epic fantasy", "folk horror": "folk horror", "body horror": "body horror", "gothic horror": "gothic horror",
  "cosmic horror": "cosmic horror", "all in text": "text-only", "in black and white": "black and white",
};
/** Groups whose words are kinds of games. "Farming sims" need no other word for games, and "tower defense" does. */
const KINDS = new Set(["Party and horror", "Action games", "Thinking games", "Building games", "Story games"]);
const NOT_A_KIND: Record<string, string> = {
  "horror without weapons": "with horror without weapons", "one hunts, all run": "where one hunts and all run", "one against thousands": "for one against thousands", "co-op chaos": "with co-op chaos", workouts: "for a workout", "music makers": "to make music with",
};
const ONE_OF: Record<string, string> = { "hidden objects": "hidden object", "falling blocks": "falling block", "arcade sports": "arcade sports", "extreme sports": "extreme sports", "realistic sports": "realistic sports", "hack and slash": "hack and slash" };
/** Words that need another beginning than "with". */
const OWN: Record<string, string> = { building: "to build things in", today: "set today", "breaking the fourth wall": "that break the fourth wall", "war": "about war", "the Bible": "from the Bible" };
/** What begins like this goes on from "games" by itself: "games in a castle", "games as a spy". */
const GOES_ON = /^(?:with|in|as|for|on|under|near|among|above|by|from|through|where|seen|scrolling|told|made|drawn|filmed|like|all|at|to|stranded|trapped|without|done|about|once|close) /;

const groupOf = ({ at }: Word): string => LANDS.find(({ from, to }) => at >= from && at < to)?.name ?? "";

type Role = { as: "before" | "kind" | "after" | "with"; text: string };
function roleOf(word: Word): Role {
  const { text } = word;
  const before = BEFORE[text];
  if (before) return { as: "before", text: before };
  const own = OWN[text] ?? NOT_A_KIND[text];
  if (own) return { as: "after", text: own };
  const group = groupOf(word);
  if (KINDS.has(group)) return /s$/i.test(text) && !ONE_OF[text] ? { as: "kind", text } : { as: "before", text: ONE_OF[text] ?? text };
  if (group === "About") return { as: "after", text: `about ${text}` };
  return GOES_ON.test(text) || text === "stranded" ? { as: "after", text } : { as: "with", text };
}

const said = (...texts: (string | false | null)[]): Part[][] => texts.flatMap((text) => (text ? [[{ text }]] : []));

const FIRST: Partial<Record<Sort, string>> = { popular: "The most popular", newest: "The newest" };

export const chosenWords = (slugs: string[] | null): ChosenWord[] =>
  (slugs ?? []).flatMap((slug) => {
    const word = wordCalled(slug);
    return word ? [{ slug, text: word.text, area: word.area }] : [];
  });

/** What the sentence of a search by feel says after "games": "like The Legend of Zelda, but less fear". */
export function feelingOf(feel: string | null, names: ReadonlyMap<number, string>): string {
  if (!feel) return "";
  const mix = readMix(new URLSearchParams(feel));
  const labels: Labels = Object.fromEntries(mix.wishes.flatMap(({ key }) => (WORDS.has(key) ? [] : [[key, wordAt(key)?.text ?? key.slice(key.lastIndexOf(".") + 1).replaceAll("_", " ")]])));
  const like = mix.like.flatMap((id) => names.get(id) ?? []);
  const says = sentence(mix, like, labels);
  if (says === "") return "";
  return like.length > 0 ? `like${says.slice("Like".length)}` : `with ${says.charAt(0).toLowerCase()}${says.slice(1)}`;
}

/** Everything that somebody has chosen as one sentence: "The best cozy games of 2020 on Nintendo Switch with farming". `feeling` is what `feelingOf` says. */
export function titleOf(query: CatalogQuery, options: FilterOptions, feeling = ""): Part[] {
  const { genre, theme, platform, from, to, play, text, score } = query;
  const words = (query.words ?? []).flatMap((slug) => wordCalled(slug) ?? []).map((word) => ({ ...roleOf(word), word: { slug: word.slug, text: word.text, area: word.area } }));
  const some = (as: Role["as"]) => words.filter((one) => one.as === as).map(({ text: says, word }): Part => ({ text: says, word }));
  const [kind, ...otherKinds] = some("kind");
  const terms = [theme && nameOf(options.themes, theme), genre && nameOf(options.genres, genre)].filter(Boolean).join(" ").toLowerCase();
  const between = (parts: Part[]): Part[] => parts.flatMap((part, at) => (at === 0 ? [part] : [{ text: at === parts.length - 1 ? " and " : ", " }, part]));
  const phrases: Part[][] = [
    [{ text: FIRST[query.sort] ?? "The best" }],
    ...some("before").map((part) => [part]),
    ...(terms ? [[{ text: terms }]] : []),
    [kind ?? { text: "games" }],
    ...(otherKinds.length > 0 ? [[{ text: "that are also " }, ...between(otherKinds)]] : []),
    ...said(
      text && `for “${text}”`,
      from === null ? to !== null && `until ${to}` : to === null ? `since ${from}` : from === to ? `of ${from}` : `from ${from} to ${to}`,
      platform && `on ${nameOf(options.platforms, platform)}`,
      play && PLAYS[play][1].charAt(0).toLowerCase() + PLAYS[play][1].slice(1),
    ),
    ...some("after").map((part) => [part]),
    ...(some("with").length > 0 ? [[{ text: "with " }, ...between(some("with"))]] : []),
    ...said(feeling, score !== null && `that have ${score} and up`),
  ];
  return phrases.flatMap((phrase, at) => (at === 0 ? phrase : [{ text: " " }, ...phrase]));
}

export const plain = (parts: Part[]): string => parts.map(({ text }) => text).join("");
