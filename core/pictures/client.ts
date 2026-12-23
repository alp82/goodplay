import { retryAfter } from "../http.ts";
import { type Clock, systemClock } from "../limiter.ts";
import type { Picture } from "./address.ts";

const IGDB = "https://images.igdb.com/igdb/image/upload";
/** Milliseconds. What isn't there by then costs a visitor more than a cover is worth. */
const TIMEOUT = 5_000;
/** Bytes. The largest that IGDB makes has about one million. */
const LARGEST = 8_000_000;
/**
 * A page full of covers that nobody has asked for yet comes at once, because so
 * many requests may be saved up. Whoever goes through the whole catalog gets no
 * more than so many a second. IGDB names no limit for its pictures.
 */
const [SAVED_UP, PER_SECOND] = [1_000, 20];
/** After so many failures in a row IGDB is away, and is left alone for so many milliseconds. */
const [ENOUGH_FAILURES, LEFT_ALONE] = [4, 30_000];

export type Answer<There> = { is: "there"; what: There } | { is: "gone" } | { is: "away" };

/** Asks IGDB's server for pictures. It knows our program and never who wants to see one. */
export class PictureClient {
  readonly #from: string;
  readonly #clock: Clock;
  readonly #log: (line: string) => void;
  #saved = SAVED_UP;
  #countedAt: number;
  #failures = 0;
  #tryAgainAt = 0;

  constructor({ from, clock = systemClock, log = () => {} }: { from?: string | undefined; clock?: Clock; log?: (line: string) => void } = {}) {
    this.#from = from || IGDB;
    this.#clock = clock;
    this.#log = log;
    this.#countedAt = clock.now();
  }

  bring(picture: Picture): Promise<Answer<Buffer>> {
    return this.#ask(picture, "GET", async (response) => {
      const bytes = Number(response.headers.get("content-length")) > LARGEST ? null : Buffer.from(await response.arrayBuffer());
      return bytes && isJpeg(bytes) ? bytes : null;
    });
  }

  /** Whether IGDB still has it. */
  isThere(picture: Picture): Promise<Answer<true>> {
    return this.#ask(picture, "HEAD", async () => true as const);
  }

  async #ask<There>({ size, id }: Picture, method: "GET" | "HEAD", read: (response: Response) => Promise<There | null>): Promise<Answer<There>> {
    if (this.#isAway()) return { is: "away" };
    await this.#untilItIsPolite();
    try {
      const response = await fetch(`${this.#from}/t_${size}/${id}.jpg`, {
        method, headers: { "User-Agent": "GoodPlay" }, redirect: "error", signal: AbortSignal.timeout(TIMEOUT),
      });
      if (response.status === 404 || response.status === 410) {
        await response.body?.cancel();
        this.#answered();
        return { is: "gone" };
      }
      const what = response.ok ? await read(response) : null;
      if (what === null) {
        if (!response.bodyUsed) await response.body?.cancel();
        return this.#failed(retryAfter(response.headers));
      }
      this.#answered();
      return { is: "there", what };
    } catch {
      return this.#failed();
    }
  }

  /** While it is away one request goes out now and then, to see whether it is back. */
  #isAway(): boolean {
    if (this.#failures < ENOUGH_FAILURES) return false;
    if (this.#clock.now() < this.#tryAgainAt) return true;
    this.#tryAgainAt = this.#clock.now() + LEFT_ALONE;
    return false;
  }

  #answered(): void {
    if (this.#failures >= ENOUGH_FAILURES) this.#log("IGDB's pictures come again.");
    this.#failures = 0;
  }

  #failed(wait = 0): { is: "away" } {
    this.#failures += 1;
    this.#tryAgainAt = Math.max(this.#tryAgainAt, this.#clock.now() + Math.max(LEFT_ALONE, wait));
    if (this.#failures === ENOUGH_FAILURES) this.#log("IGDB gives us no pictures. Those that we have go on.");
    return { is: "away" };
  }

  /** What is saved up can fall below nothing. Then everybody waits as long as it takes to earn theirs. */
  async #untilItIsPolite(): Promise<void> {
    const now = this.#clock.now();
    this.#saved = Math.min(SAVED_UP, this.#saved + ((now - this.#countedAt) / 1000) * PER_SECOND) - 1;
    this.#countedAt = now;
    if (this.#saved < 0) await this.#clock.sleep((-this.#saved / PER_SECOND) * 1000);
  }
}

const isJpeg = (bytes: Buffer): boolean => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
