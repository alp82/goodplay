import type { Database } from "../db/client.ts";
import { type Clock, systemClock } from "../limiter.ts";
import { logFailure, logLine } from "../log.ts";
import { COVER_SIZES, type Picture, pictureAddress, SCENE_SIZES } from "./address.ts";
import { PictureClient } from "./client.ts";
import { type Kept, Shelf } from "./shelf.ts";
import { type For, Tally } from "./tally.ts";

export { noteAsked } from "./shelf.ts";
export { Tally };

const [HOUR, DAY] = [60 * 60_000, 24 * 60 * 60_000];
/** Bytes that stay free for the database and everybody else on the same disk, whatever the limit says. */
const LEAVE_FREE = 2_000_000_000;
/** When there are too many, so much of them stays. Otherwise every new picture would look through all of them. */
const STAYS = 0.9;
/** A picture that was removed or replaced leaves IGDB's own server after 30 days, and ours goes no later. This leaves some days in which it or we can be away. */
const ASK_AGAIN_AFTER = 25 * DAY;
/** So often the log says how many pictures didn't come, if any. */
const SAY_AFTER = 10 * 60_000;
/** Milliseconds between two such questions. The full folder of a small server is through in a few hours, and nobody notices. */
const PAUSE = 250;
const TOGETHER = 100;

/**
 * What every picture is sent with. IGDB never puts another picture behind the
 * same name, and says the same about its own. No other site may use us as the
 * server for its pictures.
 */
export const PICTURE_HEADERS = { "Cache-Control": "public, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "same-origin" };

export type Found = { is: "there"; bytes: Buffer } | { is: "none" } | { is: "later" };

interface Options {
  sql: Database;
  folder: string;
  /** Bytes that all pictures together may take. */
  most: number;
  /** Another server than IGDB's. Only for tests. */
  from?: string | undefined;
  clock?: Clock;
  log?: (line: string) => void;
  tally?: Tally;
}

/**
 * The covers and wide pictures, on our own disk. The first who wants to see one
 * has us fetch it, and everybody after that gets ours. Only what the catalog
 * names is fetched, so nobody can use us to fetch anything else.
 */
export class Pictures {
  readonly #sql: Database;
  readonly #shelf: Shelf;
  readonly #igdb: PictureClient;
  readonly #most: number;
  readonly #clock: Clock;
  readonly #log: (line: string) => void;
  readonly #tally: Tally;
  readonly #coming = new Map<string, { who: For; found: Promise<Found> }>();
  /** Until when IGDB isn't asked again for a picture that it doesn't have. */
  readonly #gone = new Map<string, number>();
  #bytes = 0;
  /** The limit, or less when the disk is nearly full. */
  #allowed: number;
  #making: Promise<void> | null = null;
  #asking: Promise<void> | null = null;
  #complainedAt = -Infinity;

  constructor({ sql, folder, most, from, clock = systemClock, log = logLine, tally = new Tally() }: Options) {
    this.#sql = sql;
    this.#shelf = new Shelf(folder);
    this.#igdb = new PictureClient({ from, clock, log, tally });
    this.#most = most;
    this.#allowed = most;
    this.#clock = clock;
    this.#log = log;
    this.#tally = tally;
  }

  /**
   * Whoever wants the same picture at the same moment waits for the same
   * request. Only a visitor never waits for one that we make for ourselves,
   * because that one lets everybody else go first.
   */
  get(picture: Picture, who: For = "visitor"): Promise<Found> {
    const name = nameOf(picture);
    const coming = this.#coming.get(name);
    if (coming && (coming.who === "visitor" || who === "ourselves")) return coming.found;
    const found = this.#find(picture, name, who).finally(() => {
      if (this.#coming.get(name)?.found === found) this.#coming.delete(name);
    });
    this.#coming.set(name, { who, found });
    return found;
  }

  /** Whether it is ours already, so that nobody has to be asked. */
  isHere(picture: Picture): Promise<boolean> {
    return this.#shelf.has(picture);
  }

  async #find(picture: Picture, name: string, who: For): Promise<Found> {
    const kept = await this.#shelf.read(picture);
    if (kept) return { is: "there", bytes: kept };
    if ((this.#gone.get(name) ?? 0) > this.#clock.now()) return { is: "none" };
    if ((await namedOf(this.#sql, [picture])).length === 0) return { is: "none" };
    const answer = await this.#igdb.bring(picture, who);
    if (answer.is === "away") return { is: "later" };
    if (answer.is === "gone") {
      this.#noteGone(name);
      return { is: "none" };
    }
    await this.#keep(picture, answer.what);
    return { is: "there", bytes: answer.what };
  }

  #noteGone(name: string): void {
    // Only a catalog that names thousands of missing pictures gets here.
    if (this.#gone.size > 10_000) this.#gone.clear();
    this.#gone.set(name, this.#clock.now() + HOUR);
  }

  /** A full disk is no reason to show no picture. */
  async #keep(picture: Picture, bytes: Buffer): Promise<void> {
    try {
      await this.#shelf.put(picture, bytes);
      this.#bytes += bytes.length;
    } catch (error) {
      if (this.#clock.now() - this.#complainedAt < HOUR) return;
      this.#complainedAt = this.#clock.now();
      logFailure("Keeping a picture", error);
    }
    if (this.#bytes > this.#allowed) void this.makeRoom();
  }

  /** Looks after the folder from now on. */
  lookAfter(): void {
    const look = () => void this.makeRoom().then(() => this.askAgain());
    look();
    setInterval(look, HOUR).unref();
    setInterval(() => this.sayWhatFailed(), SAY_AFTER).unref();
  }

  /** One line for all of them, and none when all have come. */
  sayWhatFailed(): void {
    const line = this.#tally.take();
    if (line) this.#log(line);
  }

  /** What nobody has asked for the longest goes first. */
  makeRoom(): Promise<void> {
    return (this.#making ??= this.#makeRoom().catch((error: unknown) => logFailure("Making room for pictures", error)).finally(() => (this.#making = null)));
  }

  async #makeRoom(): Promise<void> {
    await this.#shelf.clearComing();
    const all = await this.#shelf.all();
    this.#bytes = sum(all);
    this.#allowed = Math.min(this.#most, this.#bytes + (await this.#shelf.free()) - LEAVE_FREE);
    if (this.#bytes <= this.#allowed) return;
    const before = all.length;
    all.sort((a, b) => b.askedAt - a.askedAt);
    while (all.length > 0 && this.#bytes > this.#allowed * STAYS) {
      const oldest = all.pop()!;
      await this.#shelf.drop(oldest);
      this.#bytes -= oldest.bytes;
    }
    this.#log(`Pictures: ${before - all.length} that nobody has asked for lately are gone, and ${all.length} stay with ${Math.round(this.#bytes / 1e6)} MB.`);
  }

  /** Whatever IGDB or the catalog no longer has goes from here, too. When IGDB doesn't answer, everything stays. */
  askAgain(): Promise<void> {
    return (this.#asking ??= this.#askAgain().catch((error: unknown) => logFailure("Asking for pictures again", error)).finally(() => (this.#asking = null)));
  }

  async #askAgain(): Promise<void> {
    const old = (await this.#shelf.all()).filter(({ sureAt }) => Date.now() - sureAt > ASK_AGAIN_AFTER).toSorted((a, b) => a.sureAt - b.sureAt);
    let gone = 0;
    for (let at = 0; at < old.length; at += TOGETHER) {
      const some = old.slice(at, at + TOGETHER);
      const named = new Set(await namedOf(this.#sql, some));
      for (const picture of some) {
        const { is } = named.has(picture) ? await this.#igdb.isThere(picture) : { is: "gone" };
        if (is === "away") return;
        if (is === "there") await this.#shelf.confirm(picture);
        else {
          await this.#shelf.drop(picture);
          gone += 1;
        }
        await this.#clock.sleep(PAUSE);
      }
    }
    if (gone > 0) this.#log(`Pictures: ${gone} that IGDB no longer has are gone.`);
  }
}

/** Those of them that the catalog names, in a size that is made of them. */
async function namedOf<One extends Picture>(sql: Database, pictures: One[]): Promise<One[]> {
  const ids = [...new Set(pictures.map(({ id }) => id))];
  const rows = await sql<{ id: string; isCover: boolean }[]>`
    select cover_image_id as id, true as "isCover" from catalog where cover_image_id = any(${ids}::text[])
    union select scene_image_id, false from games where scene_image_id = any(${ids}::text[])`;
  const sizes = new Map<string, readonly string[]>();
  for (const { id, isCover } of rows) sizes.set(id, [...(sizes.get(id) ?? []), ...(isCover ? COVER_SIZES : SCENE_SIZES)]);
  return pictures.filter(({ id, size }) => sizes.get(id)?.includes(size));
}

const nameOf = ({ size, id }: Picture) => pictureAddress(id, size);
const sum = (all: Kept[]) => all.reduce((bytes, one) => bytes + one.bytes, 0);
