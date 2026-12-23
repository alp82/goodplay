import { WORDS } from "./words.ts";

/** How much of something: the bigger the word on the page, the more of it. */
export const AMOUNTS = ["never", "less", "more", "lots"] as const;
export type Amount = (typeof AMOUNTS)[number];

export interface Wish {
  key: string;
  amount: Amount;
}

/** The whole search. It lives in the address: `?like=17379&more=think.logic&never=feel.fear`. */
export interface FeelQuery {
  /** The game to start from. */
  like: number | null;
  /** In the order in which they were added, because that is the order of the sentence. */
  wishes: Wish[];
}

const MOST_WISHES = 12;

export function readFeelQuery(params: URLSearchParams): FeelQuery {
  const like = /^(?:.*-)?(\d{1,9})$/.exec(params.get("like") ?? "");
  const wishes: Wish[] = [];
  for (const [name, key] of params) {
    if (!isAmount(name) || !WORDS.has(key) || wishes.some((wish) => wish.key === key)) continue;
    wishes.push({ key, amount: allowed(key, name) });
  }
  return { like: like ? Number(like[1]) : null, wishes: wishes.slice(0, MOST_WISHES) };
}

export function feelPath({ like, wishes }: FeelQuery): string {
  const parts = [...(like === null ? [] : [`like=${like}`]), ...wishes.map(({ key, amount }) => `${amount}=${key}`)];
  return parts.length > 0 ? `/feel?${parts.join("&")}` : "/feel";
}

/** Sets a wish, or adds it at the end. */
export function withWish(query: FeelQuery, wish: Wish): FeelQuery {
  const next = { key: wish.key, amount: allowed(wish.key, wish.amount) };
  const known = query.wishes.some(({ key }) => key === wish.key);
  return { ...query, wishes: known ? query.wishes.map((other) => (other.key === wish.key ? next : other)) : [...query.wishes, next] };
}

export function withoutWish(query: FeelQuery, key: string): FeelQuery {
  return { ...query, wishes: query.wishes.filter((wish) => wish.key !== key) };
}

/** One size bigger or smaller, or the same at the end of the scale. */
export function turned({ key, amount }: Wish, steps: number): Amount {
  const scale = scaleOf(key);
  return scale[Math.min(scale.length - 1, Math.max(0, scale.indexOf(amount) + steps))]!;
}

/** Of a ship there is no more or less. */
export function scaleOf(key: string): readonly Amount[] {
  return WORDS.get(key)?.byDegree ? AMOUNTS : ["never", "more"];
}

function allowed(key: string, amount: Amount): Amount {
  const scale = scaleOf(key);
  return scale.includes(amount) ? amount : amount === "less" ? "never" : "more";
}

function isAmount(name: string): name is Amount {
  return (AMOUNTS as readonly string[]).includes(name);
}

/** The small word before the big one. */
export function leadIn({ key, amount }: Wish, compared: boolean): string {
  if (!WORDS.get(key)?.byDegree) return amount === "never" ? "not" : "";
  if (compared) return { never: "no", less: "less", more: "more", lots: "a lot more" }[amount];
  return { never: "no", less: "little", more: "", lots: "a lot of" }[amount];
}

/** A wish in plain words, for a title, a screen reader and a card. */
export function wishText(wish: Wish, compared: boolean): string {
  return [leadIn(wish, compared), WORDS.get(wish.key)!.text].filter(Boolean).join(" ");
}

export function sentence({ wishes }: FeelQuery, like: string | null): string {
  const words = new Intl.ListFormat("en", { type: "conjunction" }).format(wishes.map((wish) => wishText(wish, like !== null)));
  if (like === null) return words ? `Something with ${words}`.replace(/^Something with (?=(?:in|on|at|as|with|by|among|under|for|above|down|up|inside|near|made|like|drawn|filmed|all|done|without|not|stranded)\b)/, "Something ") : "";
  return words ? `Like ${like}, but ${words}` : `Like ${like}`;
}
