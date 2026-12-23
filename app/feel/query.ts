import { WORDS } from "./words.ts";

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
}

export const EMPTY_MIX: Mix = { like: [], wishes: [] };
const [MOST_WISHES, MOST_GAMES] = [12, 3];
const ADDRESS = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;

export function readMix(params: URLSearchParams): Mix {
  const wishes: Wish[] = [];
  for (const [name, key] of params) {
    if (!isAmount(name) || !ADDRESS.test(key) || wishes.some((wish) => wish.key === key)) continue;
    wishes.push({ key, amount: allowed(key, name) });
  }
  const like = [...new Set(params.getAll("like").filter((id) => /^[1-9]\d{0,8}$/.test(id)).map(Number))];
  return { like: like.slice(0, MOST_GAMES), wishes: wishes.slice(0, MOST_WISHES) };
}

export function mixPath({ like, wishes }: Mix): string {
  const parts = [...like.map((id) => `like=${id}`), ...wishes.map(({ key, amount }) => `${amount}=${key}`)];
  return parts.length > 0 ? `/feel?${parts.join("&")}` : "/feel";
}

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

function allowed(key: string, amount: Amount): Amount {
  const scale = scaleOf(key);
  return scale.includes(amount) ? amount : amount === "less" ? "never" : "more";
}

function isAmount(name: string): name is Amount {
  return (AMOUNTS as readonly string[]).includes(name);
}

/** The small words before the big one. */
export function leadIn({ key, amount }: Wish, compared: boolean): string {
  if (!byDegree(key)) return amount === "never" ? "not" : "";
  if (compared) return { never: "no", less: "less", more: "more", lots: "a lot more" }[amount];
  return { never: "no", less: "little", more: "", lots: "a lot of" }[amount];
}

/** The words for aspects that `words.ts` has none for, by their address. */
export type Labels = Record<string, string>;

export const wordFor = (key: string, labels: Labels) => WORDS.get(key)?.text ?? labels[key] ?? key;

/** A wish in plain words, for a title, a screen reader and a card. */
export function wishText(wish: Wish, compared: boolean, labels: Labels): string {
  return [leadIn(wish, compared), wordFor(wish.key, labels)].filter(Boolean).join(" ");
}

const and = new Intl.ListFormat("en", { type: "conjunction" });

/** The whole search as a sentence. Empty when nothing is asked for. */
export function sentence({ wishes }: Mix, like: string[], labels: Labels): string {
  const words = wishes.map((wish) => wishText(wish, like.length > 0, labels));
  const list = and.format(words);
  if (like.length > 0) return `Like ${and.format(like)}${list && `, but ${list}`}`;
  return list && list[0]!.toUpperCase() + list.slice(1);
}
