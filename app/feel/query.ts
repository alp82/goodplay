import { ageText, PLAYS, readCatalogQuery, type Side, withSide } from "../../core/catalog/query.ts";
import type { Among as Said } from "../../core/feel/index.ts";
import { ASPECT_ADDRESS } from "../../core/feel/query.ts";
import { HOME, SEARCH } from "./path.ts";
import { WORDS } from "./words.ts";
import * as say from "../texts/sentence.ts";
import { LANGUAGE } from "../../core/language.ts";

/** Which games can hang at all: what a sentence can say of that, and the age, which somebody chooses. */
export interface Among extends Said {
  age: number | null;
}

/** How much of something: the bigger the word on the page, the more of it. */
export const AMOUNTS = ["never", "less", "more", "lots"] as const;
export type Amount = (typeof AMOUNTS)[number];

export interface Wish {
  /** The address of an aspect, such as `feel.tension`. */
  key: string;
  amount: Amount;
}

/** The sentence at the top of the page. It lives in the address: `?like=17379&more=think.logic&never=feel.fear`. */
export interface Mix {
  /** The games to start from. */
  like: number[];
  /** In the order in which they were added, because the sentence keeps it. */
  wishes: Wish[];
  /** Which games can hang on the wall at all. The filters of the catalog say it with the same names. */
  among: Among;
  /** The games should also suit whoever is looking. Who that is only their browser knows, so a link with it suits everybody. */
  me?: true;
}

export const ANY_GAME: Among = { play: null, age: null, platform: null, from: null, to: null };
export const EMPTY_MIX: Mix = { like: [], wishes: [], among: ANY_GAME };
const [MOST_WISHES, MOST_GAMES] = [12, 3];

/** Amounts that the search knows and the sentence has no size for. A link with one of them gets the next size. */
const BETWEEN = new Map<string, Amount>([["bit", "more"], ["slightly", "less"], ["hardly", "less"]]);

export function readMix(params: URLSearchParams): Mix {
  const wishes: Wish[] = [];
  for (const [name, key] of params) {
    const amount = isAmount(name) ? name : BETWEEN.get(name);
    if (!amount || !ASPECT_ADDRESS.test(key) || wishes.some((wish) => wish.key === key)) continue;
    wishes.push({ key, amount: allowed(key, amount) });
  }
  const like = [...new Set(params.getAll("like").filter((id) => /^[1-9]\d{0,8}$/.test(id)).map(Number))];
  return forMe({ like: like.slice(0, MOST_GAMES), wishes: wishes.slice(0, MOST_WISHES), among: readAmong(params) }, params.get("me") === "1");
}

export function readAmong(params: URLSearchParams): Among {
  const { play, age, platform, from, to, upcoming } = readCatalogQuery(params);
  return { play, age, platform, from, to, ...(upcoming && { upcoming }) };
}

/** The part of an address that says it. Empty when any game will do. */
export function amongParams(among: Among): [name: string, value: string][] {
  return (["play", "age", "platform", "from", "to", "upcoming"] as const).flatMap((name) => {
    const value = among[name];
    return value == null ? [] : [[name, value === true ? "1" : String(value)]];
  });
}

/** Adds the taste of whoever looks, or takes it away. It goes with other words: the games for somebody have a page of their own. */
export function forMe({ me: _, ...mix }: Mix, on: boolean): Mix {
  return on && !isEmptyMix(mix) ? { ...mix, me: true } : mix;
}

/** The address of a search. Without any word it is the start page, where a platform or a year still says which games hang there. */
export function mixPath({ like, wishes, among, me }: Mix, { side = "both" }: { side?: Side } = {}): string {
  const params = new URLSearchParams([...like.map((id) => ["like", String(id)]), ...wishes.map(({ key, amount }) => [amount, key])]);
  if (me && params.size > 0) params.set("me", "1");
  for (const [name, value] of amongParams(among)) params.set(name, value);
  const path = like.length + wishes.length > 0 ? SEARCH : HOME;
  return withSide(params.size > 0 ? `${path}?${params}` : path, side);
}

/** The part of its address that says all of it, also beside a word or a group that is open on the planet. */
export const mixPart = (mix: Mix): string => mixPath(mix).split("?")[1] ?? "";

/** Nothing is asked for. Which games may hang says nothing about how they should feel. */
export const isEmptyMix = ({ like, wishes }: Mix) => like.length + wishes.length === 0;

/** Sets a wish, or adds it at the end. */
export function withWish(mix: Mix, wish: Wish): Mix {
  const next = { key: wish.key, amount: allowed(wish.key, wish.amount) };
  const known = mix.wishes.some(({ key }) => key === wish.key);
  return { ...mix, wishes: known ? mix.wishes.map((other) => (other.key === wish.key ? next : other)) : [...mix.wishes, next] };
}

export function withoutWish(mix: Mix, key: string): Mix {
  return { ...mix, wishes: mix.wishes.filter((wish) => wish.key !== key) };
}

export function withGame(mix: Mix, id: number): Mix {
  return { ...mix, like: [...mix.like.filter((other) => other !== id), id].slice(-MOST_GAMES) };
}

export function withoutGame(mix: Mix, id: number): Mix {
  return { ...mix, like: mix.like.filter((other) => other !== id) };
}

/** What somebody says takes the place of what the filters say. Years go together: since 2015 is not until 1999. */
export function withAmong(mix: Mix, { play, platform, from, to, upcoming }: Said): Mix {
  const years = !upcoming && from === null && to === null ? mix.among : { from, to, ...(upcoming && { upcoming }) };
  return { ...mix, among: { ...years, age: mix.among.age, play: play ?? mix.among.play, platform: platform ?? mix.among.platform } };
}

/** One size bigger or smaller. At the end of the scale it stays as it is. */
export function turned({ key, amount }: Wish, steps: number): Amount {
  const scale = scaleOf(key);
  return scale[Math.min(scale.length - 1, Math.max(0, scale.indexOf(amount) + steps))]!;
}

/** Of a ship there is no more or less. */
export function scaleOf(key: string): readonly Amount[] {
  return byDegree(key) ? AMOUNTS : ["never", "more"];
}

const byDegree = (key: string) => WORDS.get(key)?.byDegree ?? key.split(".").length === 2;

/** Something that is there or not has no "less". */
export function allowed(key: string, amount: Amount): Amount {
  const scale = scaleOf(key);
  return scale.includes(amount) ? amount : amount === "less" ? "never" : "more";
}

function isAmount(name: string): name is Amount {
  return (AMOUNTS as readonly string[]).includes(name);
}

/** "A living world" and "the mind" are one thing. There is more of it, but not "more a living world". */
const ONE_THING = /^(?:an?|the|one) /;

/** The small words before the big one. */
export function leadIn({ key, amount }: Wish, compared: boolean, text = WORDS.get(key)?.text ?? ""): string {
  if (!byDegree(key)) return amount === "never" ? say.notSo(text) : "";
  if (ONE_THING.test(WORDS.get(key)?.text ?? "")) return say.LEAD[compared ? "oneCompared" : "onePlain"][amount];
  return say.LEAD[compared ? "compared" : "plain"][amount];
}

/** The same where a word stands for itself, as in a list. */
export function leadOf(wish: Wish, compared: boolean, text?: string): string {
  return leadIn(wish, compared, text) || (byDegree(wish.key) ? say.withIt : "");
}

/** What somebody gets who types a word that means the opposite: "easy" is less of how hard it is. */
export function opposite(amount: Amount): Amount {
  return amount === "more" || amount === "lots" ? "less" : "more";
}

/** The words for aspects that `words.ts` has none for, by their address. */
export type Labels = Record<string, string>;

export const wordFor = (key: string, labels: Labels) => WORDS.get(key)?.text ?? labels[key] ?? key;

/** The two parts of a wish: the small words, and the big one as it stands behind them. */
export function saidAs(wish: Wish, compared: boolean, labels: Labels): { lead: string; word: string } {
  const text = wordFor(wish.key, labels);
  const lead = leadIn(wish, compared, text);
  return { lead, word: say.behind(lead, text) };
}

/** A wish in plain words, for a title and a screen reader. */
export function wishText(wish: Wish, compared: boolean, labels: Labels): string {
  const { lead, word } = saidAs(wish, compared, labels);
  return [lead, word].filter(Boolean).join(" ");
}

const and = new Intl.ListFormat(LANGUAGE, { type: "conjunction" });

/** The whole search as a sentence. Empty when nothing is asked for. */
export function sentence({ wishes }: Mix, like: string[], labels: Labels, begins = true): string {
  const words = wishes.map((wish) => wishText(wish, like.length > 0, labels));
  const list = and.format(words);
  if (like.length > 0) return say.like(and.format(like), list);
  return begins && list ? list[0]!.toUpperCase() + list.slice(1) : list;
}

/** Which games can hang, in words. Empty when all can. */
export function amongText({ play, age = null, from, to, upcoming }: Said & Partial<Among>, platform: string | null): string {
  return [play && say.playSaid(PLAYS[play][1]), age !== null && say.playSaid(ageText(age)), upcoming && say.upcoming, say.yearsSaid(from, to), platform && say.forPlatform(platform)].filter(Boolean).join(", ");
}
