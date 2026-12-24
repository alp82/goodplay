/**
 * The ground of the planet: rings of cells from pole to pole, each cell as
 * wide and high as a cover. How many rings there are says everything about it,
 * so the server and the browser work out the same ground from one number.
 * This file runs in both.
 */

/** Width to height of a cover. */
export const COVER_SHAPE = 3 / 4;
/** Two rows of cells make a ring, so a large cover, two cells wide and two high, stands in one. */
export const ROWS = 2;
const FEWEST_CELLS = 3;
/** In the last rings before a pole covers may come a little closer to each other, or there would be holes. */
const CLOSER_AT_POLES = 0.72;

export interface Ring {
  /** Latitude of its upper edge. */
  top: number;
  /** Cells side by side, in each of its two rows. */
  wide: number;
  /** The number of its first cell. */
  first: number;
}

export interface Grid {
  rings: Ring[];
  /** Height of a cell, as an angle. */
  height: number;
  cells: number;
}

/** A direction from the middle of the planet, of length 1. */
export type Direction = readonly [x: number, y: number, z: number];

export function gridOf(rings: number): Grid {
  const height = Math.PI / (ROWS * rings);
  const all: Ring[] = [];
  let first = 0;
  for (let at = 0; at < rings; at += 1) {
    const top = Math.PI / 2 - ROWS * height * at;
    const low = top - ROWS * height;
    const around = Math.max(Math.min(Math.cos(top), Math.cos(low)), Math.cos((top + low) / 2) * CLOSER_AT_POLES);
    const wide = Math.max(FEWEST_CELLS, Math.floor((2 * Math.PI * around) / (height * COVER_SHAPE)));
    all.push({ top, wide, first });
    first += wide * ROWS;
  }
  return { rings: all, height, cells: first };
}

/** The smallest planet with so many cells. */
export function ringsFor(cells: number): number {
  let rings = 1;
  while (gridOf(rings).cells < cells) rings += 1;
  return rings;
}

export interface Cell {
  ring: number;
  row: number;
  column: number;
}

export function cellAt({ rings }: Grid, cell: number): Cell {
  let [low, high] = [0, rings.length - 1];
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (rings[middle]!.first <= cell) low = middle;
    else high = middle - 1;
  }
  const { first, wide } = rings[low]!;
  return { ring: low, row: Math.floor((cell - first) / wide), column: (cell - first) % wide };
}

export function numberOf({ rings }: Grid, { ring, row, column }: Cell): number {
  const { first, wide } = rings[ring]!;
  return first + row * wide + ((column % wide) + wide) % wide;
}

export const directionOf = (lat: number, lon: number): Direction => [Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon)];
export const latOf = ([, y]: Direction): number => Math.asin(Math.min(1, Math.max(-1, y)));
export const lonOf = ([x, , z]: Direction): number => Math.atan2(x, z);

/** Where the cover of a cell hangs. A large one hangs in the middle of its four cells, and its cell is the upper left one. */
export function placeOf(grid: Grid, cell: number, isLarge = false): { lat: number; lon: number } {
  const { ring, row, column } = cellAt(grid, cell);
  const { top, wide } = grid.rings[ring]!;
  const size = isLarge ? ROWS : 1;
  return { lat: top - grid.height * (row + size / 2), lon: (2 * Math.PI * (column + size / 2)) / wide };
}

/** The four cells of a large cover, the first one its own. */
export function cellsOfLarge(grid: Grid, cell: number): number[] {
  const at = cellAt(grid, cell);
  return [0, 1].flatMap((down) => [0, 1].map((right) => numberOf(grid, { ring: at.ring, row: down, column: at.column + right })));
}

/**
 * The covers are packed into sheets, one picture for neighbours that are seen
 * together. From far away one small sheet has many of them, and up close there
 * are more and sharper ones.
 */
export interface Tier {
  name: "far" | "mid" | "near";
  /** Rings and columns that a sheet has, about. */
  rings: number;
  columns: number;
  /** Pixels of a cover. */
  width: number;
  height: number;
}

export const TIERS: Tier[] = [
  { name: "far", rings: 8, columns: 16, width: 15, height: 20 },
  { name: "mid", rings: 4, columns: 8, width: 60, height: 80 },
  { name: "near", rings: 2, columns: 6, width: 132, height: 176 },
];

/** One sheet: which cells it has, and where in its picture they are. */
export interface Tile {
  ring: number;
  rings: number;
  sector: number;
  sectors: number;
  /** Cells side by side in the widest row, with room for a large cover that reaches over the edge. */
  columns: number;
}

export function tilesOf(grid: Grid, tier: Tier): Tile[] {
  const tiles: Tile[] = [];
  for (let ring = 0; ring < grid.rings.length; ring += tier.rings) {
    const rings = Math.min(tier.rings, grid.rings.length - ring);
    const widest = Math.max(...grid.rings.slice(ring, ring + rings).map(({ wide }) => wide));
    const sectors = Math.max(1, Math.round(widest / tier.columns));
    for (let sector = 0; sector < sectors; sector += 1) {
      const columns = Math.max(...grid.rings.slice(ring, ring + rings).map(({ wide }) => firstColumn(wide, sector + 1, sectors) - firstColumn(wide, sector, sectors))) + 1;
      tiles.push({ ring, rings, sector, sectors, columns });
    }
  }
  return tiles;
}

const firstColumn = (wide: number, sector: number, sectors: number) => Math.ceil((sector * wide) / sectors);

export interface Slots {
  tile: Uint16Array;
  column: Uint8Array;
  row: Uint8Array;
}

/** For each cell the sheet that has it, and its column and row there. */
export function slotsOf(grid: Grid, tiles: Tile[]): Slots {
  const slots = { tile: new Uint16Array(grid.cells), column: new Uint8Array(grid.cells), row: new Uint8Array(grid.cells) };
  for (const [index, { ring, rings, sector, sectors }] of tiles.entries()) {
    for (let down = 0; down < rings; down += 1) {
      const { first, wide } = grid.rings[ring + down]!;
      const [from, to] = [firstColumn(wide, sector, sectors), firstColumn(wide, sector + 1, sectors)];
      for (let row = 0; row < ROWS; row += 1) {
        for (let column = from; column < to; column += 1) {
          const cell = first + row * wide + column;
          slots.tile[cell] = index;
          slots.column[cell] = column - from;
          slots.row[cell] = down * ROWS + row;
        }
      }
    }
  }
  return slots;
}

/** Pixels of a whole sheet. */
export const sheetSize = (tile: Tile, tier: Tier): { width: number; height: number } => ({ width: tile.columns * tier.width, height: tile.rings * ROWS * tier.height });
