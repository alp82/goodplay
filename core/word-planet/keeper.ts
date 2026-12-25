import { randomUUID } from "node:crypto";
import { mkdir, open, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { Database } from "../db/client.ts";
import { stampOfPrints } from "../feel/memory.ts";
import { logFailure, logLine } from "../log.ts";
import { readMapFile } from "../planet/address.ts";
import { readMap } from "../planet/index.ts";
import { hashOf, type Sheets } from "../planet/sheets.ts";
import { IN_TOWER, NONE, writeWordFile } from "./address.ts";
import { inCommon } from "./common.ts";
import { Having } from "./having.ts";
import { LIST, type Order } from "./strength.ts";

/** When games are put in order by another rule, all of it is worked out anew. */
const FORMAT = 2;
const LOOK_AFTER = 5 * 60_000;
/** Somebody may still look at the planet from before. */
const BEFORE = 3;
/** Another version of the site can run beside this one, with an order of its own, so the files of the last ones stay. */
const BESIDE = 2;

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
  #having: { key: string; having: Having } | null = null;
  #making: Promise<void> | null = null;
  #missedAt = -Infinity;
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
    const known = this.#order?.key === key ? this.#order : await this.#kept(key);
    if (known && (await this.#isWhole(known))) {
      await this.#learn(known);
      return void (this.#order = known);
    }
    const start = performance.now();
    const order = await workOut(words);
    if (!order) return;
    await mkdir(this.#folder, { recursive: true });
    await this.#write(`about-${key}.bin`, order.about);
    await this.#write(`order-${key}.bin`, pack(order));
    await this.#learn({ key, order });
    this.#order = { key, order };
    await this.#forgetOld(key);
    logLine(`Planet of words: the games of ${words.length} words are in order after ${Math.round((performance.now() - start) / 1000)} s.`);
  }

  async #kept(key: string): Promise<{ key: string; order: Omit<Order, "about"> } | null> {
    const file = await readFile(join(this.#folder, `order-${key}.bin`)).catch(() => null);
    return file && { key, order: unpack(file, this.#options.words.length) };
  }
  /** Whether the table that belongs to it is there as well, and all of it. */
  async #isWhole({ key, order }: { key: string; order: Omit<Order, "about"> }): Promise<boolean> {
    const about = await stat(this.#aboutOf(key)).catch(() => null);
    return about?.size === this.#options.words.length * order.ids.length;
  }
  /** Which game has which word stays in memory, because every choice of words asks for all of them. The table that it comes from is eight times as large. */
  async #learn({ key, order }: { key: string; order: Omit<Order, "about"> }): Promise<void> {
    if (this.#having?.key === key) return;
    const [size, words] = [order.ids.length, this.#options.words.length];
    const having = new Having(order.ids, words);
    const about = await open(this.#aboutOf(key));
    try {
      const line = new Uint8Array(size);
      for (let word = 0; word < words; word += 1) {
        await about.read(line, 0, size, word * size);
        having.learn(word, line);
      }
    } finally {
      await about.close();
    }
    this.#having = { key, having };
  }
  #aboutOf = (key: string) => join(this.#folder, `about-${key}.bin`);

  async #forgetOld(own: string): Promise<void> {
    const files = await Promise.all((await readdir(this.#folder)).map(async (name) => {
      const path = join(this.#folder, name);
      return { path, key: /-(.+)\.bin$/.exec(name)?.[1], at: (await stat(path).catch(() => null))?.mtimeMs ?? 0 };
    }));
    const others = new Set(files.toSorted((a, b) => b.at - a.at).flatMap(({ key }) => (key && key !== own ? [key] : [])));
    const stay = new Set<string | undefined>([own, ...[...others].slice(0, BESIDE)]);
    for (const { path, key } of files) if (!stay.has(key)) await rm(path, { force: true });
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

  /** The games that have all of these words, in no order. Null when one of them is no word, or when nobody can say it right now. */
  gamesWith(addresses: string[]): number[] | null {
    const words = this.#wordsAt(addresses);
    const having = this.#having?.having;
    return words && having ? having.idsOf(having.all(words)) : null;
  }

  /** For each word how many games would have it as well as these. `among` keeps to certain games. */
  countsWith(addresses: string[], among: Iterable<number> | null): number[] | null {
    const words = this.#wordsAt(addresses);
    const having = this.#having?.having;
    if (!words || !having) return null;
    const all = having.all(words);
    return having.counts(among ? having.among(all, among) : all);
  }

  /** All games that have words at all. */
  get games(): Uint32Array | null {
    return this.#having?.having.ids ?? null;
  }

  #wordsAt(addresses: string[]): number[] | null {
    const words = addresses.flatMap((address) => this.#at.get(address) ?? []);
    return words.length < addresses.length ? null : words;
  }

  /** The games of a word, the best first, or those that several words have in common. Null when there is no such word, or when nobody can say it right now. */
  async wall(...addresses: string[]): Promise<OnWall[] | null> {
    const words = addresses.flatMap((address) => this.#at.get(address) ?? []);
    const map = this.#options.planet.shown;
    if (words.length === 0 || words.length < addresses.length || !this.#order || !map) return null;
    const colors = await this.#colorsOf(map.file);
    const { best, ids } = this.#order.order;
    const [word] = words as [number];
    const rows = words.length > 1 ? await this.#common(words) : [...best.subarray(word * LIST, (word + 1) * LIST)].filter((row) => row !== NONE);
    if (!rows) return null;
    return rows.map((row) => {
      const id = ids[row]!;
      const place = map.index.get(id) ?? null;
      const [r = 0, g = 0, b = 0] = place === null || !colors ? [] : colors.subarray(place * 3, place * 3 + 3);
      return { id, place, color: (r << 16) | (g << 8) | b };
    });
  }

  /** How much each game is about each word is a table of some thirty megabytes, so only the lines of these words are read. Null when it is gone, and then it is made anew. */
  async #common(words: number[]): Promise<number[] | null> {
    if (!this.#order) return null;
    const { key, order } = this.#order;
    const size = order.ids.length;
    const about = await open(this.#aboutOf(key)).catch(() => null);
    if (!about) return this.#misses();
    try {
      const lines = await Promise.all(words.map((word) => about.read(new Uint8Array(size), 0, size, word * size)));
      if (lines.some(({ bytesRead }) => bytesRead < size)) return this.#misses();
      return inCommon(lines.map(({ buffer }) => buffer), order);
    } finally {
      await about.close();
    }
  }

  /** At once, but where it can't be written not for everybody who asks. */
  #misses(): null {
    if (performance.now() - this.#missedAt < LOOK_AFTER) return null;
    this.#missedAt = performance.now();
    void this.make();
    return null;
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

const bytesOf = ({ buffer, byteOffset, byteLength }: Uint16Array | Uint32Array | Float32Array) => new Uint8Array(buffer, byteOffset, byteLength);
const pack = ({ ids, fame, series, counts, best }: Order): Uint8Array => Buffer.concat([ids, fame, series, counts, best].map(bytesOf));
/** Three numbers of four bytes for each game, and then two bytes each for the words. */
function unpack(file: Buffer, words: number): Omit<Order, "about"> {
  const all = new Uint8Array(file).buffer;
  const games = (all.byteLength - words * 2 - words * LIST * 2) / 12;
  const counted = games * 12;
  return {
    ids: new Uint32Array(all, 0, games), fame: new Float32Array(all, games * 4, games), series: new Uint32Array(all, games * 8, games),
    counts: new Uint16Array(all, counted, words), best: new Uint16Array(all, counted + words * 2, words * LIST),
  };
}
