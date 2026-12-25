import { createHash } from "node:crypto";
import type { Queryable } from "../db/client.ts";
import { HIGHEST_PEAK, type MapGames, writeMapFile } from "./address.ts";
import { directionOf, type Grid, gridOf, sheetSize, type Slots, slotsOf, type Tier, type Tile, TIERS, tilesOf } from "./grid.ts";
import type { PlanetMap } from "./map.ts";

/** When the pixels of a sheet mean something else, all of them are made anew. */
const FORMAT = 1;
/** Colors for covers that aren't there yet: a dark marble of what the site is painted with. */
const MARBLE = [[58, 38, 92], [40, 44, 96], [86, 34, 82], [46, 30, 70], [34, 52, 92], [70, 40, 104]];

/** A sheet that is on the disk. */
export interface Made {
  /** What it shows. When the planet wants something else there, it is made again. */
  shows: string;
  file: string;
  /** Not all of its covers came. */
  lacks: boolean;
  /** The colors of its covers, for the sheets of the first tier. */
  colors?: string;
  /** The same covers one by one (`singles.ts`), the sheet they were cut out of, and what that showed. Those from before that was written down don't say it. */
  singles?: { file: string; of: string; shows?: string };
}

/** The single covers of a sheet, unless they were cut while other games hung there. */
export const singlesOf = ({ shows, file, singles }: Made) => (singles && (singles.of === file || singles.shows === shows) ? singles : null);

export interface PlacedCover {
  index: number;
  imageId: string;
  isLarge: boolean;
  column: number;
  row: number;
}

export interface Wanted {
  name: string;
  tier: Tier;
  tile: Tile;
  covers: PlacedCover[];
  shows: string;
}

/** What the pages need of the planet that visitors have right now. */
export interface Shown {
  file: string;
  /** The place of each game in the lists of the map. */
  index: Map<number, number>;
  grid: Grid;
  map: PlanetMap;
  /** By tier: what each sheet has on it, and its file once there is one. */
  sheets: { covers: PlacedCover[]; file: string | null; singles: string | null; size: { width: number; height: number }; tier: Tier }[][];
}

export interface Row {
  gameId: number;
  imageId: string | null;
  combined: number | null;
  popularity: number;
}

/** What the planet looks like when everything is done, worked out once for each round. */
export class Work {
  readonly map: PlanetMap;
  readonly grid: Grid;
  readonly index: Map<number, number>;
  readonly wanted: Wanted[] = [];
  readonly names = new Set<string>();
  readonly #tiles: Tile[][];
  readonly #games: Omit<MapGames, "colors">;

  constructor(map: PlanetMap, rows: Map<number, Row>) {
    this.map = map;
    this.grid = gridOf(map.rings);
    const { places } = map;
    this.index = new Map(places.map(({ gameId }, index) => [gameId, index]));
    this.#tiles = TIERS.map((tier) => tilesOf(this.grid, tier));
    this.#games = {
      ids: Uint32Array.from(places, ({ gameId }) => gameId),
      cells: Uint32Array.from(places, ({ cell }) => cell),
      isLarge: Uint8Array.from(places, ({ isLarge }) => (isLarge ? 1 : 0)),
      peaks: Uint8Array.from(places, ({ gameId }) => peakOf(rows.get(gameId))),
    };
    for (const [level, tier] of TIERS.entries()) this.#want(tier, this.#tiles[level]!, rows);
    const order = this.#patches();
    this.wanted.sort((a, b) => order(a) - order(b));
  }

  #want(tier: Tier, tiles: Tile[], rows: Map<number, Row>): void {
    const slots: Slots = slotsOf(this.grid, tiles);
    const covers = tiles.map((): PlacedCover[] => []);
    for (const [index, { gameId, cell, isLarge }] of this.map.places.entries()) {
      const imageId = rows.get(gameId)?.imageId;
      if (imageId) covers[slots.tile[cell]!]!.push({ index, imageId, isLarge, column: slots.column[cell]!, row: slots.row[cell]! });
    }
    for (const [number, tile] of tiles.entries()) {
      const name = `${tier.name}-${number}`;
      this.names.add(name);
      const shows = hashOf(JSON.stringify([FORMAT, tier, tile, covers[number]!.map(({ imageId, isLarge, column, row }) => [imageId, isLarge, column, row])]));
      this.wanted.push({ name, tier, tile, covers: covers[number]!, shows });
    }
  }

  /** What people see first comes first, with all its tiers, because its covers are there then. */
  #patches(): (wanted: Wanted) => number {
    const middleOf = ({ ring, rings, sector, sectors }: Tile) => {
      const { top } = this.grid.rings[ring]!;
      return directionOf(top - this.grid.height * rings, (2 * Math.PI * (sector + 0.5)) / sectors);
    };
    const apart = (a: readonly number[], b: readonly number[]) => (a[0]! - b[0]!) ** 2 + (a[1]! - b[1]!) ** 2 + (a[2]! - b[2]!) ** 2;
    const start = directionOf(this.map.start.lat, this.map.start.lon);
    const patches = this.#tiles[0]!.map(middleOf).toSorted((a, b) => apart(a, start) - apart(b, start));
    const orders = new Map(this.wanted.map((wanted) => {
      const middle = middleOf(wanted.tile);
      let nearest = 0;
      for (let patch = 1; patch < patches.length; patch += 1) if (apart(patches[patch]!, middle) < apart(patches[nearest]!, middle)) nearest = patch;
      return [wanted.name, nearest * TIERS.length + TIERS.indexOf(wanted.tier)];
    }));
    return ({ name }) => orders.get(name) ?? 0;
  }

  fileWith(sheets: Record<string, Made>): Uint8Array {
    const { rings, start, regions, places } = this.map;
    const colors = Uint8Array.from(places.flatMap((_, index) => marbleOf(index)));
    for (const { name, tier, covers, shows } of this.wanted) {
      const made = tier.name === "far" ? sheets[name] : undefined;
      if (made?.shows !== shows || !made.colors) continue;
      const own = Buffer.from(made.colors, "base64");
      for (const [at, { index }] of covers.entries()) colors.set(own.subarray(at * 3, at * 3 + 3), index * 3);
    }
    return writeMapFile({
      rings, start, games: places.length,
      regions: regions.map(({ name, level, lat, lon }) => ({ name, level, lat: round(lat), lon: round(lon) })),
      // A sheet from before the last change would show covers in places that others have now.
      sheets: this.sheetsWith(sheets).map((all) => all.map(({ file }) => file)),
    }, { ...this.#games, colors });
  }

  sheetsWith(made: Record<string, Made>): Shown["sheets"] {
    const wanted = new Map(this.wanted.map((one) => [one.name, one]));
    return TIERS.map((tier, level) => this.#tiles[level]!.map((tile, number) => {
      const name = `${tier.name}-${number}`;
      const { covers = [], shows } = wanted.get(name) ?? {};
      const own = made[name]?.shows === shows ? made[name] : undefined;
      return { covers, tier, size: sheetSize(tile, tier), file: own?.file ?? null, singles: (own && singlesOf(own)?.file) ?? null };
    }));
  }
}

export const readRows = async (sql: Queryable, { places }: PlanetMap): Promise<Map<number, Row>> => {
  const rows = await sql<Row[]>`
    select game_id as "gameId", cover_image_id as "imageId", combined, popularity from catalog
    where game_id = any(${places.map(({ gameId }) => gameId)}::int[])`;
  return new Map(rows.map((row) => [row.gameId, row]));
};

/** The best games that many people know stand highest. */
function peakOf(row: Row | undefined): number {
  if (!row?.combined) return 0;
  const good = Math.min(1, Math.max(0, (row.combined - 70) / 22)) ** 1.5;
  const known = Math.min(1, Math.max(0.2, Math.log(Math.max(1, row.popularity) / 10) / 3));
  return Math.round(good * known * HIGHEST_PEAK);
}

export const marbleOf = (index: number): number[] => MARBLE[(index * 7 + (index >> 3)) % MARBLE.length]!.slice();
const round = (value: number) => Math.round(value * 1e4) / 1e4;
export const hashOf = (content: Uint8Array | string) => createHash("sha256").update(content).digest("hex").slice(0, 16);
