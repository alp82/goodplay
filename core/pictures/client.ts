import { retryAfter } from "../http.ts";
import { type Clock, systemClock } from "../limiter.ts";
import type { Picture } from "./address.ts";
import { type For, Tally } from "./tally.ts";

const IGDB = "https://images.igdb.com/igdb/image/upload";
/**
 * Milliseconds for each try. Nearly all pictures are there after 300, so the
 * first try is given up early. Whatever really takes long gets its time with the next.
 */
const TIMEOUTS = [2_000, 5_000, 5_000];
/** Milliseconds before the second and the third try. */
const PAUSES = [100, 600];
/** Milliseconds for all tries together. A visitor's request ends after eight seconds (`app/crowd.server.ts`). */
const ALTOGETHER = 7_000;
/** With less time than this another try isn't worth it. */
const LEAST = 500;
/** Bytes. The largest that IGDB makes has about one million. */
const LARGEST = 8_000_000;
/**
 * A page full of covers that nobody has asked for yet comes at once, because so
 * many requests may be saved up. Whoever goes through the whole catalog gets no
 * more than so many a second. IGDB names no limit for its pictures.
 */
const [SAVED_UP, PER_SECOND] = [1_000, 20];
/** So many of those that are saved up are only for visitors. What we fetch for ourselves waits before it takes one of them. */
const FOR_VISITORS = 800;
/** After so many pictures in a row that didn't come, however often we tried, IGDB is away, and is left alone for so many milliseconds. */
const [ENOUGH_FAILURES, LEFT_ALONE] = [4, 30_000];

export type Answer<There> = { is: "there"; what: There } | { is: "gone" } | { is: "away" };

type Tried<There> = Exclude<Answer<There>, { is: "away" }> | { is: "failed"; isWorthAnother: boolean; wait: number };

/** Asks IGDB's server for pictures. It knows our program and never who wants to see one. */
export class PictureClient {
  readonly #from: string;
  readonly #clock: Clock;
  readonly #log: (line: string) => void;
  readonly #tally: Tally;
  #saved = SAVED_UP;
  #countedAt: number;
  /** Told apart, so that nothing that fails for the planet keeps a cover from a visitor. */
  readonly #trouble: Record<For, { failures: number; againAt: number }> = { visitor: { failures: 0, againAt: 0 }, ourselves: { failures: 0, againAt: 0 } };

  constructor({ from, clock = systemClock, log = () => {}, tally = new Tally() }: { from?: string | undefined; clock?: Clock; log?: (line: string) => void; tally?: Tally } = {}) {
    this.#from = from || IGDB;
    this.#clock = clock;
    this.#log = log;
    this.#tally = tally;
    this.#countedAt = clock.now();
  }

  async bring(picture: Picture, who: For = "visitor"): Promise<Answer<Buffer>> {
    const { answer, tries } = await this.#ask(who, (timeout) => this.#try(picture, "GET", timeout, readJpeg));
    this.#tally.note(who, answer.is === "away" ? "failed" : tries > 1 ? "late" : "came");
    return answer;
  }

  /** Whether IGDB still has it. Only we ourselves want to know that. */
  async isThere(picture: Picture): Promise<Answer<true>> {
    return (await this.#ask("ourselves", (timeout) => this.#try(picture, "HEAD", timeout, async () => true as const))).answer;
  }

  /** One request can always fail, so there is another one. Each of them counts for the limit. */
  async #ask<There>(who: For, attempt: (timeout: number) => Promise<Tried<There>>): Promise<{ answer: Answer<There>; tries: number }> {
    let end = Infinity;
    for (let tries = 1; ; tries += 1) {
      if (this.#isAway(who)) return { answer: { is: "away" }, tries };
      await this.#untilItIsPolite(who);
      if (tries === 1) end = this.#clock.now() + ALTOGETHER;
      // A timer takes only whole milliseconds, and the clock has fractions.
      const tried = await attempt(Math.min(TIMEOUTS[tries - 1]!, Math.max(LEAST, Math.round(end - this.#clock.now()))));
      if (tried.is !== "failed") {
        this.#answered();
        return { answer: tried, tries };
      }
      const pause = PAUSES[tries - 1];
      if (pause === undefined || !tried.isWorthAnother || this.#clock.now() + pause + LEAST > end) {
        this.#failed(who, tried.wait);
        return { answer: { is: "away" }, tries };
      }
      await this.#clock.sleep(pause);
    }
  }

  async #try<There>({ size, id }: Picture, method: "GET" | "HEAD", timeout: number, read: (response: Response) => Promise<There | null>): Promise<Tried<There>> {
    try {
      const response = await fetch(`${this.#from}/t_${size}/${id}.jpg`, {
        method, headers: { "User-Agent": "GoodPlay" }, redirect: "error", signal: AbortSignal.timeout(timeout),
      });
      const what = response.ok ? await read(response) : null;
      if (what !== null) return { is: "there", what };
      if (!response.bodyUsed) await response.body?.cancel();
      if (response.status === 404 || response.status === 410) return { is: "gone" };
      const wait = retryAfter(response.headers);
      // Whoever says "not now" or "not you" isn't asked again at once.
      return { is: "failed", isWorthAnother: wait === undefined && (response.ok || response.status >= 500), wait: wait ?? 0 };
    } catch {
      return { is: "failed", isWorthAnother: true, wait: 0 };
    }
  }

  /** While it is away one request goes out now and then, to see whether it is back. We ourselves also wait while it is away for visitors. */
  #isAway(who: For): boolean {
    const [own, { visitor }] = [this.#trouble[who], this.#trouble];
    const now = this.#clock.now();
    if (visitor.failures >= ENOUGH_FAILURES && now < visitor.againAt) return true;
    if (own.failures < ENOUGH_FAILURES) return false;
    if (now < own.againAt) return true;
    own.againAt = now + LEFT_ALONE;
    return false;
  }

  /** It is there, whoever has asked. */
  #answered(): void {
    const { visitor, ourselves } = this.#trouble;
    if (visitor.failures >= ENOUGH_FAILURES) this.#log("IGDB's pictures come again.");
    visitor.failures = ourselves.failures = 0;
  }

  #failed(who: For, wait: number): void {
    const own = this.#trouble[who];
    own.failures += 1;
    own.againAt = Math.max(own.againAt, this.#clock.now() + Math.max(LEFT_ALONE, wait));
    if (who === "visitor" && own.failures === ENOUGH_FAILURES) this.#log("IGDB gives us no pictures. Those that we have go on.");
  }

  /** What is saved up can fall below nothing for visitors. Then everybody waits as long as it takes to earn theirs. */
  async #untilItIsPolite(who: For): Promise<void> {
    const least = who === "ourselves" ? FOR_VISITORS + 1 : -Infinity;
    for (this.#earn(); this.#saved < least; this.#earn()) await this.#clock.sleep(Math.ceil(((least - this.#saved) / PER_SECOND) * 1000));
    this.#saved -= 1;
    if (this.#saved < 0) await this.#clock.sleep((-this.#saved / PER_SECOND) * 1000);
  }

  #earn(): void {
    const now = this.#clock.now();
    this.#saved = Math.min(SAVED_UP, this.#saved + ((now - this.#countedAt) / 1000) * PER_SECOND);
    this.#countedAt = now;
  }
}

async function readJpeg(response: Response): Promise<Buffer | null> {
  if (Number(response.headers.get("content-length")) > LARGEST) return null;
  const bytes = Buffer.from(await response.arrayBuffer());
  return isJpeg(bytes) ? bytes : null;
}

const isJpeg = (bytes: Buffer): boolean => bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
