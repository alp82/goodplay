import { readCatalogQuery } from "../../core/catalog/query.ts";
import type { Among as Said } from "../../core/feel/index.ts";

/** Which games can hang at all: what a sentence can say of that, and the age, which somebody chooses. */
export interface Among extends Said {
  age: number | null;
}

/** Games for you uses the same filters as a search by feel, without loading its vocabulary. */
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
