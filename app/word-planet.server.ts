import { resolve } from "node:path";
import { Worker } from "node:worker_threads";
import { planetFolder } from "../core/config.ts";
import { type Order, type Told, WordPlanet } from "../core/word-planet/index.ts";
import { sql } from "./database.server.ts";
import { planet } from "./planet.server.ts";
import { ROUND_OF_WORDS } from "./word-planet/words.ts";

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
