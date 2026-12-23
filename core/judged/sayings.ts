import type { Database } from "../db/client.ts";
import { understand, type Understood } from "../feel/index.ts";
import { type Question, readRows } from "./lists.ts";

/** A sentence as people ask for games, and what it means. */
export interface Saying {
  /** As with the questions, nobody reads the blind ones. */
  part: Question["part"];
  ask: string;
  /**
   * What has to be understood, each as one or more ways that are all right:
   * `+any.trains|move.trains` is wanted, `-fight.amount` is less of it or none,
   * `=portal` is a game or one of its series, and `@switch`, `from:1990` and
   * `to:1999` say which games, as does `play:two-online`.
   */
  means: string[][];
}

export const readSayings = (): Saying[] => readRows("sayings.tsv").map(([part, ask = "", means = ""]) => ({ part: part as Saying["part"], ask, means: means.split(" ").map((one) => one.split("|")) }));

/** What became of one sentence. */
export interface Heard {
  saying: Saying;
  /** Of what it means, what wasn't understood. */
  missed: string[];
  /** Traits and games that were understood and that it doesn't mean. */
  unmeant: string[];
  understood: number;
  left: string[];
}

export async function hear(sql: Database, sayings: Saying[]): Promise<Heard[]> {
  const heard: Heard[] = [];
  for (const saying of sayings) heard.push(compare(saying, await understand(sql, saying.ask)));
  return heard;
}

function compare(saying: Saying, { like, more, less, never, among, left }: Understood): Heard {
  const said = [...more.map(({ address }) => `+${address}`), ...[...less, ...never].map(({ address }) => `-${address}`), ...like.map(({ slug }) => `=${slug}`), ...(among.play ? [`play:${among.play}`] : [])];
  const isSaid = (way: string, one: string) => way === one || (way[0] === "=" && one[0] === "=" && isRelated(way, one));
  const isAmong = (way: string) => way === `@${among.platform}` || isYear(way, "from:", among.from) || isYear(way, "to:", among.to);
  return {
    saying, left, understood: said.length,
    missed: saying.means.filter((ways) => !ways.some((way) => isAmong(way) || said.some((one) => isSaid(way, one)))).map((ways) => ways.join("|")),
    unmeant: said.filter((one) => !saying.means.some((ways) => ways.some((way) => isSaid(way, one)))),
  };
}

/** "Recent" begins a year later every year, and nobody means it that exactly. */
const MOST_OFF = 2;
const isYear = (way: string, side: "from:" | "to:", year: number | null) => way.startsWith(side) && year !== null && Math.abs(year - Number(way.slice(side.length))) <= MOST_OFF;

/** Another game of the same series: they share a longer word. */
function isRelated(one: string, other: string): boolean {
  const words = one.slice(1).split("-").filter((word) => word.length > 3);
  return other.slice(1).split("-").some((word) => words.includes(word));
}

/** In percent. */
export interface Hearing {
  /** Of all that the sentences mean, what was understood. */
  understood: number;
  /** Sentences of which nothing was missed. */
  whole: number;
  /** Of all that was understood, what no sentence means. */
  unmeant: number;
  /** Sentences with a word that nothing fits. */
  left: number;
}

export function hearing(heard: Heard[]): Hearing {
  const share = (part: number, all: number) => (100 * part) / Math.max(1, all);
  const sum = (count: (one: Heard) => number) => heard.reduce((all, one) => all + count(one), 0);
  const means = sum(({ saying }) => saying.means.length);
  return {
    understood: share(means - sum(({ missed }) => missed.length), means), whole: share(sum(({ missed }) => (missed.length === 0 ? 1 : 0)), heard.length),
    unmeant: share(sum(({ unmeant }) => unmeant.length), sum(({ understood }) => understood)), left: share(sum(({ left }) => (left.length > 0 ? 1 : 0)), heard.length),
  };
}
