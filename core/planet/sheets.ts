export { nearest } from "./around.ts";
import { randomUUID } from "node:crypto";
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { Database } from "../db/client.ts";
import { type Clock, systemClock } from "../limiter.ts";
import { logFailure, logLine } from "../log.ts";
import type { Found } from "../pictures/index.ts";
import { COVERS_AT_ONCE, isPlanetFile, readMapFile, writeCovers } from "./address.ts";
import { type Around, aroundGame, type Beside, besideGame } from "./around.ts";
import { sheetSize, type Tier } from "./grid.ts";
import { readMap } from "./map.ts";
import { areWhole, cutApart, Singles } from "./singles.ts";
import { hashOf, type Made, marbleOf, readRows, type Shown, singlesOf, type Wanted, Work } from "./work.ts";

export type { Around };
export { hashOf };

const [MINUTE, DAY] = [60_000, 24 * 60 * 60_000];
/** So often somebody looks whether games or covers have changed. */
const LOOK_AFTER = 5 * MINUTE;
/** While sheets are made, visitors get those that are done so often. */
const SHOW_AFTER = 45_000;
/** Milliseconds between two covers that nobody has asked for yet. That leaves a quarter of what we may ask for to the visitors (`pictures/client.ts`). */
const PAUSE = 70;
/** Somebody may still look at the planet with the sheets from before. */
const STAYS = DAY;
/** So many covers together. More would take memory and be no faster. */
const TOGETHER = 6;
/** After so many in a row that didn't come, IGDB is away, and the next look goes on. */
const ENOUGH_MISSING = 24;
const NIGHT = { r: 30, g: 22, b: 42 };
const QUALITY: Record<Tier["name"], number> = { far: 60, mid: 66, near: 72 };
/** What a browser gets under a name never changes. Only our own composition for a shared link can travel. Individual covers and sheets stay here. */
export const PLANET_HEADERS = { "Cache-Control": "public, max-age=31536000, immutable", "Cross-Origin-Resource-Policy": "same-origin" };

interface State {
  map: string | null;
  sheets: Record<string, Made>;
  /** Files that nothing leads to any more, and since when. */
  left: Record<string, number>;
}

interface Options {
  sql: Database;
  folder: string;
  /** Where the covers come from. `isHere` says whether that takes a request to IGDB. */
  covers: { get: (imageId: string) => Promise<Found>; isHere: (imageId: string) => Promise<boolean> };
  clock?: Clock;
  log?: (line: string) => void;
}

/**
 * The covers of the planet, packed into sheets, so that a browser gets
 * thousands of them with a few requests. The site makes them by itself, one
 * after the other, from the covers that lie beside them, and only those where
 * something has changed. Until a sheet is there its covers are plain colors.
 */
export class Sheets {
  readonly #options: Required<Options>;
  readonly #files: string;
  #state: State = { map: null, sheets: {}, left: {} };
  #hasRead = false;
  #shown: Shown | null = null;
  #making: Promise<void> | null = null;
  #misses = 0;
  #singles: Singles | null = null;
  /** Of older maps, whether they number the games as this one does. */
  #alike: { index: Shown["index"]; maps: Map<string, boolean> } | null = null;

  constructor(options: Options) {
    this.#options = { clock: systemClock, log: logLine, ...options };
    this.#files = join(options.folder, "files");
  }

  /** The planet that visitors get, or null when there is none. */
  get shown(): Shown | null {
    return this.#shown;
  }

  /** The numbers of the games on one sheet of the first tier. */
  gamesOn(sheet: number): number[] {
    if (!this.#shown) return [];
    const { sheets, map } = this.#shown;
    return sheets[0]![sheet]?.covers.map(({ index }) => map.places[index]!.gameId) ?? [];
  }

  /** The name of the region that a game hangs in, or null when it has no place that can be seen yet. */
  regionOf(gameId: number): { name: string | null } | null {
    if (!this.#shown) return null;
    const { map, index, sheets } = this.#shown;
    const own = index.get(gameId);
    if (own === undefined || !sheets[0]!.some(({ file }) => file)) return null;
    const { region } = map.places[own]!;
    return { name: map.regions.find(({ id }) => id === region)?.name ?? null };
  }

  /** What hangs around a game, or null when it has no place. */
  around(gameId: number, isPhone = false): Around | null {
    return this.#shown && aroundGame(this.#shown, gameId, isPhone);
  }

  /** The covers beside a game, as pictures of their own. */
  beside(gameId: number): Beside[] {
    return this.#shown ? besideGame(this.#shown, gameId) : [];
  }

  async read(name: string): Promise<Buffer | null> {
    return isPlanetFile(name) ? readFile(join(this.#files, name)).catch(() => null) : null;
  }

  /** Whether the numbers on that map mean the same games as on the one that visitors get now. It gets another name with every sheet, and other numbers only when games come or go. */
  async isNumberedLike(map: string): Promise<boolean> {
    const { shown } = this;
    if (!shown) return false;
    if (map === shown.file) return true;
    if (this.#alike?.index !== shown.index) this.#alike = { index: shown.index, maps: new Map() };
    const { maps } = this.#alike;
    const known = maps.get(map);
    if (known !== undefined) return known;
    const file = await this.read(map);
    if (!file) return false;
    const { ids } = readMapFile(new Uint8Array(file).buffer).games;
    const isAlike = ids.length === shown.index.size && ids.every((id, at) => shown.index.get(id) === at);
    maps.set(map, isAlike);
    return isAlike;
  }

  /** Single covers in the size of one tier, from wherever they hang, as `readCovers` takes them apart. Null for a map with other numbers than the one that visitors get now. */
  async covers({ map, tier, who }: { map: string; tier: number; who: number[] }): Promise<Uint8Array | null> {
    if ((tier !== 1 && tier !== 2) || !(await this.isNumberedLike(map)) || !this.#shown) return null;
    if (this.#singles?.shown !== this.#shown) this.#singles = new Singles(this.#shown, this.#files);
    return writeCovers(await this.#singles.read(tier, who.slice(0, COVERS_AT_ONCE)));
  }

  /** Keeps them fresh from now on. */
  lookAfter(): void {
    const look = () => void this.make();
    look();
    setInterval(look, LOOK_AFTER).unref();
  }

  /** Makes what is missing, the part first that people see first. */
  make(): Promise<void> {
    return (this.#making ??= this.#make().catch((error: unknown) => logFailure("Making the planet", error)).finally(() => (this.#making = null)));
  }

  async #make(): Promise<void> {
    const { sql, clock, log } = this.#options;
    const map = await readMap(sql);
    if (!map) {
      this.#shown = null;
      return;
    }
    sharp.cache(false);
    sharp.concurrency(1);
    await mkdir(this.#files, { recursive: true });
    if (!this.#hasRead) this.#state = await this.#readState();
    this.#hasRead = true;
    const work = new Work(map, await readRows(sql, map));
    for (const [name, { file, singles }] of Object.entries(this.#state.sheets)) {
      if (work.names.has(name)) continue;
      this.#state.left[file] = Date.now();
      if (singles) this.#state.left[singles.file] = Date.now();
      delete this.#state.sheets[name];
    }
    await this.#show(work);
    this.#misses = 0;
    let [made, shownAt] = [0, clock.now()];
    const missing = [];
    for (const wanted of work.wanted) if (await this.#isMissing(wanted)) missing.push(wanted);
    for (const wanted of missing) {
      if (this.#misses >= ENOUGH_MISSING) break;
      await this.#makeSheet(wanted);
      made += 1;
      if (clock.now() - shownAt < SHOW_AFTER) continue;
      await this.#show(work);
      shownAt = clock.now();
    }
    const isCut = await this.#cut(work);
    if (made > 0 || isCut) await this.#show(work);
    if (made > 0) {
      log(`Planet: ${made} of ${work.wanted.length} sheets are new${this.#misses >= ENOUGH_MISSING ? ". The others wait for their covers" : ""}.`);
    }
    await this.#clear();
  }

  /** Whoever looks for something gets its covers one by one. They come out of the sheets that are there, so nobody has to ask for a cover again. True when something is new. */
  async #cut(work: Work): Promise<boolean> {
    const { clock } = this.#options;
    let [isNew, shownAt] = [false, clock.now()];
    for (const { name, tier, covers, shows } of work.wanted) {
      const made = this.#state.sheets[name];
      if (tier.name === "far" || !made || made.shows !== shows) continue;
      if (made.singles?.of === made.file && (await areWhole(join(this.#files, made.singles.file), covers.length))) continue;
      const sheet = await readFile(join(this.#files, made.file)).catch(() => null);
      if (!sheet) continue;
      const singles = await cutApart(sheet, tier, covers).catch(() => null);
      if (!singles) {
        // The sheet itself is broken, so the next look makes it again.
        made.lacks = true;
        continue;
      }
      const file = `one-${name}-${hashOf(singles)}.bin`;
      await this.#write(file, singles);
      if (made.singles && made.singles.file !== file) this.#state.left[made.singles.file] = Date.now();
      delete this.#state.left[file];
      made.singles = { file, of: made.file, shows };
      isNew = true;
      if (clock.now() - shownAt < SHOW_AFTER) continue;
      await this.#show(work);
      shownAt = clock.now();
    }
    return isNew;
  }

  async #isMissing({ name, shows }: Wanted): Promise<boolean> {
    const before = this.#state.sheets[name];
    return !before || before.shows !== shows || before.lacks || !(await isThere(join(this.#files, before.file)));
  }

  async #makeSheet({ name, tier, tile, covers, shows }: Wanted): Promise<void> {
    const { width, height } = sheetSize(tile, tier);
    const pixels = Buffer.alloc(width * height * 3);
    for (let at = 0; at < pixels.length; at += 3) [pixels[at], pixels[at + 1], pixels[at + 2]] = [NIGHT.r, NIGHT.g, NIGHT.b];
    const colors = Buffer.alloc(covers.length * 3);
    let missing = 0;
    for (let from = 0; from < covers.length; from += TOGETHER) {
      await Promise.all(covers.slice(from, from + TOGETHER).map(async (cover, offset) => {
        const size = cover.isLarge ? 2 : 1;
        const [wide, tall] = [tier.width * size, tier.height * size];
        const color = marbleOf(cover.index);
        const picture = await this.#cover(cover.imageId, wide, tall);
        if (picture) averageOf(picture).forEach((value, k) => (color[k] = value));
        else missing += 1;
        colors.set(color, (from + offset) * 3);
        const [left, top] = [cover.column * tier.width, cover.row * tier.height];
        for (let row = 0; row < tall; row += 1) {
          const to = ((top + row) * width + left) * 3;
          if (picture) picture.copy(pixels, to, row * wide * 3, (row + 1) * wide * 3);
          else for (let at = to; at < to + wide * 3; at += 1) pixels[at] = color[(at - to) % 3]!;
        }
      }));
    }
    const sheet = await sharp(pixels, { raw: { width, height, channels: 3 } }).webp({ quality: QUALITY[tier.name], effort: 4 }).toBuffer();
    const file = `${name}-${hashOf(sheet)}.webp`;
    await this.#write(file, sheet);
    const before = this.#state.sheets[name];
    // Where other games hang now, the old ones would be taken for them.
    const singles = before?.shows === shows ? singlesOf(before) : null;
    if (before && before.file !== file) this.#state.left[before.file] = Date.now();
    delete this.#state.left[file];
    this.#state.sheets[name] = { shows, file, lacks: missing > 0, ...(singles && { singles: { ...singles, shows } }), ...(tier.name === "far" && { colors: colors.toString("base64") }) };
  }

  /** The pixels of a cover in this size, or null when it isn't to be had. */
  async #cover(imageId: string, width: number, height: number): Promise<Buffer | null> {
    const { covers, clock } = this.#options;
    if (this.#misses >= ENOUGH_MISSING) return null;
    if (!(await covers.isHere(imageId))) await clock.sleep(PAUSE * TOGETHER);
    const found = await covers.get(imageId);
    if (found.is === "later") this.#misses += 1;
    if (found.is !== "there") return null;
    this.#misses = 0;
    // A broken picture is as good as none, and must not keep the others away.
    return sharp(found.bytes).resize(width, height, { fit: "cover" }).flatten({ background: NIGHT }).toColourspace("srgb").raw().toBuffer().catch(() => null);
  }

  /** From now on visitors get the planet with all sheets that are there. */
  async #show(work: Work): Promise<void> {
    const state = this.#state;
    const file = work.fileWith(state.sheets);
    const name = `map-${hashOf(file)}.bin`;
    if (name !== state.map) {
      await this.#write(name, Buffer.from(file));
      if (state.map) state.left[state.map] = Date.now();
      delete state.left[name];
      state.map = name;
    }
    await this.#write("../state.json", Buffer.from(JSON.stringify(state)));
    this.#shown = { file: name, index: work.index, grid: work.grid, map: work.map, sheets: work.sheetsWith(state.sheets) };
  }

  async #readState(): Promise<State> {
    try {
      return { ...this.#state, ...(JSON.parse(await readFile(join(this.#options.folder, "state.json"), "utf8")) as State) };
    } catch {
      return this.#state;
    }
  }

  /** Whoever reads at the same moment gets the whole file. */
  async #write(name: string, bytes: Buffer): Promise<void> {
    // While a new version comes, two containers write here, and in both the site can have the same process number.
    const coming = join(this.#options.folder, `.coming-${randomUUID()}`);
    await writeFile(coming, bytes);
    await rename(coming, join(this.#files, name));
  }

  /** Files that nobody can still need. One that no list has comes from a site that was stopped in between. */
  async #clear(): Promise<void> {
    const state = this.#state;
    const used = new Set([state.map, ...Object.values(state.sheets).flatMap(({ file, singles }) => (singles ? [file, singles.file] : [file]))]);
    for (const file of await readdir(this.#files)) {
      if (used.has(file)) continue;
      state.left[file] ??= Date.now();
      if (Date.now() - state.left[file] < STAYS) continue;
      await rm(join(this.#files, file), { force: true });
      delete state.left[file];
    }
    await this.#write("../state.json", Buffer.from(JSON.stringify(state)));
  }
}

const isThere = (file: string) => stat(file).then(() => true, () => false);

function averageOf(pixels: Buffer): number[] {
  const sums = [0, 0, 0];
  for (let at = 0; at < pixels.length; at += 1) sums[at % 3]! += pixels[at]!;
  return sums.map((sum) => Math.round((sum / pixels.length) * 3));
}
