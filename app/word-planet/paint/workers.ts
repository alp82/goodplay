import { bring } from "../../planet/bring.ts";
import type { Ink, LettersFile } from "./letters.ts";
import type { Asked } from "./unpack.worker.ts";
import { WORKER_FILE } from "../files.ts";

/** Those that fetch and unpack beside the page. */
export const openWorkers = (): Worker[] => Array.from({ length: 3 }, () => new Worker(WORKER_FILE, { type: "module" }));

/** Milliseconds for both pictures and the worker’s reply. */
const DEADLINE = 15_000;

/** The letters, out of the pictures at these addresses. The page fetches them, because the document has asked for them already. */
export async function bringInk(worker: Worker, file: LettersFile, addresses: readonly string[]): Promise<Ink> {
  const stop = new AbortController();
  const { port1, port2 } = new MessageChannel();
  const timer = setTimeout(() => stop.abort(), DEADLINE);
  try {
    return await new Promise<Ink>((then, fails) => {
      const { signal } = stop;
      worker.addEventListener("error", () => stop.abort(), { signal });
      signal.addEventListener("abort", () => fails(new Error("No worker")));
      port1.onmessage = ({ data }: MessageEvent<Ink | null>) => (data ? then(data) : fails(new Error("No letters")));
      Promise.all(addresses.map(async (address) => (await bring(address, { signal })).blob())).then((pictures) => {
        if (!signal.aborted) worker.postMessage({ kind: "ink", file, pictures, tell: port2 } satisfies Asked, [port2]);
      }).catch(fails);
    });
  } finally {
    clearTimeout(timer);
    stop.abort();
    port1.close();
    port2.close();
  }
}
