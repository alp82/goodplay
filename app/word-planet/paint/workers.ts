import { bring } from "../../planet/bring.ts";
import type { Ink, LettersFile } from "./letters.ts";
import type { Asked } from "./unpack.worker.ts";
import WORKER_FILE from "./unpack.worker.ts?worker&url";

/** Those that fetch and unpack beside the page. */
export const openWorkers = (): Worker[] => Array.from({ length: 3 }, () => new Worker(WORKER_FILE, { type: "module" }));

/** The letters, out of the pictures at these addresses. The page fetches them, because the document has asked for them already. */
export async function bringInk(worker: Worker, file: LettersFile, addresses: readonly string[]): Promise<Ink> {
  const pictures = await Promise.all(addresses.map(async (address) => (await bring(address)).blob()));
  const { port1, port2 } = new MessageChannel();
  const comes = new Promise<Ink>((then, fails) => {
    port1.onmessage = ({ data }: MessageEvent<Ink | null>) => (data ? then(data) : fails(new Error("No letters")));
    worker.addEventListener("error", () => fails(new Error("No worker")), { once: true });
  });
  worker.postMessage({ kind: "ink", file, pictures, tell: port2 } satisfies Asked, [port2]);
  return comes.finally(() => port1.close());
}
