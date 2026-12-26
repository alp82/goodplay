import { createHmac, randomBytes } from "node:crypto";
import type { Kept } from "./kept.server.ts";

const PLACES = 4;
const READING = 64;
const WAIT = 4_000;
const MINUTE = 60_000;
const PER_NETWORK = 6;
const TOTAL = 24;
export interface Made { bytes: Buffer; complete: boolean }
type Draw = (signal: AbortSignal) => Promise<Made | null>;

/** Only misses cost a turn. Forget even the salted counters every minute. */
export class Line {
  readonly #disk: Pick<Kept, "get" | "put">;
  readonly #pending = new Map<string, Promise<Made | null>>();
  readonly #used = new Map<string, number>();
  readonly #wait: number;
  #salt = randomBytes(32);
  #since = performance.now();
  #total = 0;
  #reading = 0;
  #last = Promise.resolve();

  constructor(disk: Pick<Kept, "get" | "put">, wait = WAIT) {
    this.#disk = disk;
    this.#wait = wait;
  }

  #allow(network: string) {
    if (performance.now() - this.#since >= MINUTE) {
      this.#used.clear();
      this.#total = 0;
      this.#since = performance.now();
      this.#salt = randomBytes(32);
    }
    if (this.#total >= TOTAL) return false;
    const key = createHmac("sha256", this.#salt).update(network).digest("hex");
    const count = this.#used.get(key) ?? 0;
    if (count >= PER_NETWORK) return false;
    this.#used.set(key, count + 1);
    this.#total++;
    return true;
  }

  async get(path: string, network: string, draw: Draw): Promise<Made | null> {
    const pending = this.#pending.get(path);
    if (pending) return pending;
    if (this.#reading >= READING) return null;
    this.#reading++;
    const bytes = await this.#disk.get(path).finally(() => this.#reading--);
    if (bytes) return { bytes, complete: true };
    const again = this.#pending.get(path);
    if (again) return again;
    if (this.#pending.size >= PLACES || !this.#allow(network)) return null;

    const answer = Promise.withResolvers<Made | null>();
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
      answer.resolve(null);
    }, this.#wait);
    this.#pending.set(path, answer.promise);
    // Keep the place until the worker has stopped, even when the caller has already left.
    this.#last = this.#last.then(async () => {
      if (controller.signal.aborted) return;
      const made = await draw(controller.signal);
      if (controller.signal.aborted) return;
      answer.resolve(made);
      if (made?.complete) await this.#disk.put(path, made.bytes);
    }).catch(() => answer.resolve(null)).finally(() => {
      clearTimeout(timer);
      this.#pending.delete(path);
    });
    return answer.promise;
  }
}
