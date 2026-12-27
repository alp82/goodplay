import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { planetFolder } from "../core/config.ts";
import { WORD_PLANET } from "../core/word-planet/address.ts";
import { type Order, type Told, WordPlanet } from "../core/word-planet/index.ts";
import { sql } from "./database.server.ts";
import { planet } from "./planet.server.ts";
import { GROUP, groupPath, wordPath } from "./word-planet/groups.ts";
import { landMoved } from "./word-planet/moved.server.ts";
import type { Ground } from "./word-planet/newest.ts";
import { type Land, landCalled, LANDS, ROUND_OF_WORDS, type Word, wordAt, wordCalled } from "./word-planet/words.ts";

// The development server loads this module again after every change, and two would write the same files.
const kept = globalThis as { goodplayWordPlanet?: WordPlanet };
/** Built, it lies beside the server. Everywhere else Node runs it as it is. */
const file = import.meta.env?.PROD ? new URL("./ordering.js", import.meta.url) : resolve("app/word-planet/ordering.ts");

const inThread = (words: Told[]) => new Promise<Order | null>((done, fail) => {
  const worker = new Worker(file, { workerData: words });
  worker.once("message", ({ order, failed }: { order?: Order | null; failed?: string }) => (failed === undefined ? done(order ?? null) : fail(new Error(failed))));
  worker.once("error", fail);
  worker.once("exit", () => fail(new Error("The thread ended without an answer")));
  worker.unref();
});

function open(): WordPlanet {
  const words = new WordPlanet({ sql, folder: planetFolder(), words: ROUND_OF_WORDS.map(({ address, text }) => ({ address, text })), planet, order: inThread });
  words.lookAfter();
  return words;
}

export const wordPlanet = (kept.goodplayWordPlanet ??= open());

/** What an address of the search by feel shows beside a search: all of it, one group of words, or the games of a word or of two or three together. */
export type Place = { shows: "start" } | { shows: "group"; group: Land } | { shows: "word"; words: Word[] };

/** Null when nothing is called like that. */
export function readPlace(first?: string, ...others: (string | undefined)[]): Place | null {
  if (first === undefined) return { shows: "start" };
  const rest = others.filter((slug) => slug !== undefined);
  if (first === GROUP) {
    const group = rest.length === 1 ? landCalled(rest[0]!) : undefined;
    return group ? { shows: "group", group } : null;
  }
  const words = new Set([first, ...rest].flatMap((slug) => wordCalled(slug) ?? []));
  return words.size <= rest.length ? null : { shows: "word", words: [...words] };
}

/** Where a group is now that was called otherwise, or null. */
export function movedGroup(first?: string, second?: string, third?: string): string | null {
  const group = first === GROUP && second !== undefined && third === undefined ? landMoved(second) : undefined;
  return group ? groupPath(group.name) : null;
}

/** The words of a group, as a page shows them. */
export const wordsOf = ({ from, to }: Land) => ROUND_OF_WORDS.slice(from, to).map(({ slug, text, isFirst }) => ({ slug, text, isFirst }));

/** The games of a word, or those that some have in common, as they stand on the planet, the best example first. `only` keeps to certain games, and with `turnOf` those of an earlier turn come first. */
export async function examplesOf(addresses: string[], only: ReadonlySet<number> | null = null, turnOf?: (id: number) => number): Promise<number[] | undefined> {
  return (await wordPlanet.wall(addresses, only, turnOf))?.map(({ id }) => id);
}

/** The addresses of all words that so many games have, and of the groups. */
export function placesWith(games: number): string[] {
  const counts = wordPlanet.counts;
  if (!counts) return [];
  return [...LANDS.map(({ name }) => groupPath(name)), ...ROUND_OF_WORDS.filter(({ at }) => counts[at]! >= games).map(({ slug }) => wordPath([slug]))];
}

/** What the planet calls the words that the search has a longer or shorter name for. A word in the sentence is the same one. */
export const calledThere = (addresses: string[]): Record<string, string> => Object.fromEntries(addresses.flatMap((address) => {
  const word = wordAt(address);
  return word ? [[address, word.text]] : [];
}));

/** The file that the browser draws it from, and the name of the map whose server hands out its covers. Null as long as there are none, and then the page is a list. */
export async function readGround(): Promise<Ground | null> {
  await wordPlanet.started;
  const shown = await wordPlanet.shown();
  return shown && { file: `${WORD_PLANET}/${shown.file}`, map: shown.map };
}

/** The games that have all of these words, which stand in an address by their slugs. */
export async function gamesWith(slugs: string[]): Promise<number[] | null> {
  await wordPlanet.started;
  const words = slugs.map(wordCalled);
  return words.every((word) => word !== undefined) ? wordPlanet.gamesWith(words.map(({ address }) => address)) : null;
}
