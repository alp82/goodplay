import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { planetFolder } from "../core/config.ts";
import { WORD_PLANET } from "../core/word-planet/address.ts";
import { type Order, type Told, WordPlanet } from "../core/word-planet/index.ts";
import { sql } from "./database.server.ts";
import { planet } from "./planet.server.ts";
import { ROUND_OF_WORDS, wordAt } from "./word-planet/words.ts";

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

/** At most two words have a wall together. */
const MOST = 2;

/** The words that an address opens, as in `/feel?at=feel.curiosity`. */
export const readAt = (params: URLSearchParams): string[] => (params.get("at") ?? "").split(",").filter((address) => wordAt(address)).slice(0, MOST);

/** What the planet calls the words that the search has a longer or shorter name for. A word in the sentence is the same one. */
export const calledThere = (addresses: string[]): Record<string, string> => Object.fromEntries(addresses.flatMap((address) => {
  const word = wordAt(address);
  return word ? [[address, word.text]] : [];
}));

/** The file that the browser draws it from, and the name of the map whose server hands out its covers. Null as long as there are none, and then the page is a list. */
export async function readGround(): Promise<{ file: string; map: string } | null> {
  const shown = await wordPlanet.shown();
  return shown && { file: `${WORD_PLANET}/${shown.file}`, map: shown.map };
}
