import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Database } from "../db/client.ts";
import { stampOfPrints } from "../feel/memory.ts";
import { logFailure, logLine } from "../log.ts";
import { readMapFile } from "../planet/address.ts";
import { readMap } from "../planet/index.ts";
import { hashOf, type Sheets } from "../planet/sheets.ts";
import { IN_TOWER, NONE, writeWordFile } from "./address.ts";
import { LIST, type Order } from "./strength.ts";

/** When games are put in order by another rule, all of it is worked out anew. */
const FORMAT = 1;
const LOOK_AFTER = 5 * 60_000;
/** Somebody may still look at the planet from before. */
const BEFORE = 3;

export interface Told {
  address: string;
  text: string;
}
/** What visitors get right now. */
export interface ShownWords {
  file: string;
  bytes: Uint8Array;
  /** The map of the planet of all games that its numbers belong to. */
  map: string;
}
/** A game on the wall of a word. */
export interface OnWall {
  id: number;
  /** Its number on that map, or null when it has no place there. */
  place: number | null;
  color: number;
}

interface Options {
  sql: Database;
  folder: string;
  words: Told[];
  /** The planet of all games. The covers come from there. */
  planet: Sheets;
  /** Works out the order. It takes some ten seconds, so it happens in another thread. */
  order: (words: Told[]) => Promise<Order | null>;
}

/** What the planet of words needs from the server: which games stand on which word, the best first. It is worked out when fingerprints or the catalog have changed, and lies beside the planet of all games. */
export class WordPlanet {
  readonly #options: Options;
  readonly #folder: string;
  readonly #at: Map<string, number>;
  #order: { key: string; order: Omit<Order, "about"> } | null = null;
  #making: Promise<void> | null = null;
  #colors: { map: string; colors: Uint8Array } | null = null;
  #shown: { map: string; key: string; shown: ShownWords } | null = null;
  readonly #before = new Map<string, Uint8Array>();

  constructor(options: Options) {
    this.#options = options;
    this.#folder = join(options.folder, "words");
    this.#at = new Map(options.words.map(({ address }, at) => [address, at]));
  }

  lookAfter(): void {
    const look = () => void this.make();
    look();
    setInterval(look, LOOK_AFTER).unref();
  }

  make(): Promise<void> {
    return (this.#making ??= this.#make().catch((error: unknown) => logFailure("Making the planet of words", error)).finally(() => (this.#making = null)));
  }

  async #make(): Promise<void> {
    const { sql, words, order: workOut } = this.#options;
    const [stamp, map] = [await stampOfPrints(sql), await readMap(sql)];
    if (stamp === null || !map) return void (this.#order = null);
    const key = hashOf(JSON.stringify([FORMAT, stamp, map.changedAt, words.map(({ address, text }) => `${address} ${text}`)]));
    if (this.#order?.key === key) return;
    const kept = await readFile(join(this.#folder, `order-${key}.bin`)).catch(() => null);
    if (kept) return void (this.#order = { key, order: unpack(kept, words.length) });
    const start = performance.now();
    const order = await workOut(words);
    if (!order) return;
    await mkdir(this.#folder, { recursive: true });
    await this.#write(`about-${key}.bin`, order.about);
    await this.#write(`order-${key}.bin`, pack(order));
    this.#order = { key, order };
    for (const file of await readdir(this.#folder)) if (!file.includes(key)) await rm(join(this.#folder, file), { force: true });
    logLine(`Planet of words: the games of ${words.length} words are in order after ${Math.round((performance.now() - start) / 1000)} s.`);
  }

  /** The file for the browser, or null while there is none. */
  async shown(): Promise<ShownWords | null> {
    const { planet } = this.#options;
    const map = planet.shown;
    if (!this.#order || !map) return null;
    if (this.#shown?.map === map.file && this.#shown.key === this.#order.key) return this.#shown.shown;
    const { key, order } = this.#order;
    const colors = await this.#colorsOf(map.file);
    if (!colors) return null;
    const number = new Map<number, number>();
    const best = new Uint16Array(order.counts.length * IN_TOWER).fill(NONE);
    for (let word = 0; word < order.counts.length; word += 1) {
      let at = word * IN_TOWER;
      for (let k = 0; k < LIST && at < (word + 1) * IN_TOWER; k += 1) {
        const row = order.best[word * LIST + k]!;
        const place = row === NONE ? undefined : map.index.get(order.ids[row]!);
        if (place === undefined) continue;
        let own = number.get(place);
        if (own === undefined) number.set(place, (own = number.size));
        best[at++] = own;
      }
    }
    const places = Uint32Array.from(number.keys());
    const bytes = writeWordFile({ places, best, counts: order.counts, colors: Uint8Array.from([...places].flatMap((place) => [...colors.subarray(place * 3, place * 3 + 3)])) });
    const shown = { file: `${hashOf(bytes)}.bin`, bytes, map: map.file };
    this.#shown = { map: map.file, key, shown };
    this.#before.set(shown.file, bytes);
    for (const file of [...this.#before.keys()].slice(0, -BEFORE)) this.#before.delete(file);
    return shown;
  }

  read(file: string): Uint8Array | null {
    return this.#before.get(file) ?? null;
  }

  /** How many games have each word, or null while nobody has counted yet. */
  get counts(): Uint16Array | null {
    return this.#order?.order.counts ?? null;
  }

  /** The games of a word, the best first. Null when there is no such word. */
  async wall(address: string): Promise<OnWall[] | null> {
    const word = this.#at.get(address);
    const map = this.#options.planet.shown;
    if (word === undefined || !this.#order || !map) return null;
    const colors = await this.#colorsOf(map.file);
    const { best, ids } = this.#order.order;
    return [...best.subarray(word * LIST, (word + 1) * LIST)].filter((row) => row !== NONE).map((row) => {
      const id = ids[row]!;
      const place = map.index.get(id) ?? null;
      const [r = 0, g = 0, b = 0] = place === null || !colors ? [] : colors.subarray(place * 3, place * 3 + 3);
      return { id, place, color: (r << 16) | (g << 8) | b };
    });
  }

  async #colorsOf(map: string): Promise<Uint8Array | null> {
    if (this.#colors?.map === map) return this.#colors.colors;
    const file = await this.#options.planet.read(map);
    if (!file) return null;
    const { colors } = readMapFile(new Uint8Array(file).buffer).games;
    this.#colors = { map, colors };
    return colors;
  }

  /** Whoever reads at the same moment gets the whole file. */
  async #write(name: string, bytes: Uint8Array): Promise<void> {
    const coming = join(this.#options.folder, `.coming-${randomUUID()}`);
    await writeFile(coming, bytes);
    await rename(coming, join(this.#folder, name));
  }
}

const bytesOf = ({ buffer, byteOffset, byteLength }: Uint16Array | Uint32Array) => new Uint8Array(buffer, byteOffset, byteLength);
const pack = ({ ids, counts, best }: Order): Uint8Array => Buffer.concat([ids, counts, best].map(bytesOf));
function unpack(file: Buffer, words: number): Omit<Order, "about"> {
  const all = new Uint8Array(file).buffer;
  const [bestLong, countsLong] = [words * LIST * 2, words * 2];
  const idsLong = all.byteLength - bestLong - countsLong;
  return { ids: new Uint32Array(all, 0, idsLong / 4), counts: new Uint16Array(all, idsLong, words), best: new Uint16Array(all, idsLong + countsLong, words * LIST) };
}
