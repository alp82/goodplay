import { alike, type Arrows } from "./arrows.ts";
import { around, chance } from "./chance.ts";
import { cellAt, cellsOfLarge, type Grid, numberOf, placeOf, directionOf, ROWS } from "./grid.ts";
import { hold } from "./settle.ts";

/**
 * Gives every game a cell of its own, as near as possible to where it wants to
 * be. This is for a planet that is made, or that grows. A single new game
 * finds its cell in `places.ts`.
 */

/** Steps in which crowds spread out, and how far each one goes. */
const SPREADS = 360;
const PART = 0.35;
/** A large cover looks at so many places near its own. */
const LOOKS_AT = 900;
/** Large covers don't hang in the last rings before a pole. */
const AWAY_FROM_POLE = 3;

const breathe = () => new Promise(setImmediate);

/** The directions of all cells, three numbers for each. */
export function groundOf(grid: Grid): Float64Array {
  const ground = new Float64Array(grid.cells * 3);
  for (let cell = 0; cell < grid.cells; cell += 1) {
    const { lat, lon } = placeOf(grid, cell);
    ground.set(directionOf(lat, lon), cell * 3);
  }
  return ground;
}

/**
 * Crowds spread out until every part of the planet has as many games as the
 * next one. Each step moves everybody a little along one line, in the order in
 * which they stand there, so neighbours stay neighbours.
 */
export async function spread(at: Float64Array, weights: Uint8Array, ground: Float64Array, steps = SPREADS): Promise<void> {
  const owners = [...weights].flatMap((weight, game) => new Array<number>(weight).fill(game));
  const count = owners.length;
  if (count < 2) return;
  const next = chance(3);
  const moves = new Float64Array(at.length);
  const [own, aims] = [new Float64Array(count), new Float64Array(count)];
  const cells = ground.length / 3;
  for (let step = 0; step < steps; step += 1) {
    if (step % 8 === 0) await breathe();
    moves.fill(0);
    for (const line of threeLines(next)) {
      for (let index = 0; index < count; index += 1) {
        const from = owners[index]! * 3;
        own[index] = at[from]! * line[0]! + at[from + 1]! * line[1]! + at[from + 2]! * line[2]! + (next() - 0.5) * 2e-4;
        // Any cells will do, as long as they are spread like all of them.
        const cell = Math.floor(((index + next()) / count) * cells) * 3;
        aims[index] = ground[cell]! * line[0]! + ground[cell + 1]! * line[1]! + ground[cell + 2]! * line[2]!;
      }
      aims.sort();
      const order = orderOf(own);
      for (let place = 0; place < count; place += 1) {
        const index = order[place]!;
        const game = owners[index]!;
        const move = (aims[place]! - own[index]!) / weights[game]!;
        for (let k = 0; k < 3; k += 1) moves[game * 3 + k]! += move * line[k]!;
      }
    }
    for (let game = 0; game < weights.length; game += 1) {
      for (let k = game * 3; k < game * 3 + 3; k += 1) at[k]! += moves[k]! * PART;
      hold(at, game, 1);
    }
  }
}

/** Three lines at right angles, turned any way. */
function threeLines(next: () => number): number[][] {
  const lines: number[][] = [];
  while (lines.length < 3) {
    let line = [around(next), around(next), around(next)];
    for (const before of lines) {
      const shared = line.reduce((sum, value, k) => sum + value * before[k]!, 0);
      line = line.map((value, k) => value - shared * before[k]!);
    }
    const length = Math.hypot(...line);
    if (length > 1e-3) lines.push(line.map((value) => value / length));
  }
  return lines;
}

/** The numbers of the values from the smallest to the largest. */
function orderOf(values: Float64Array): Uint32Array {
  // The place of each value hides in its last digits, because sorting plain numbers is ten times faster than sorting with a function.
  const keys = new Float64Array(values.length);
  const step = 1 / 2 ** 26;
  for (let index = 0; index < values.length; index += 1) keys[index] = Math.round((values[index]! + 2) / step) * 2 ** 24 + index;
  keys.sort();
  return Uint32Array.from(keys, (key) => key % 2 ** 24);
}

export interface Hung {
  /** The cell of each game. */
  cells: Int32Array;
  isLarge: Uint8Array;
}

/** `large` are the games that get a large cover, the best first. */
export function hang(grid: Grid, ground: Float64Array, at: Float64Array, large: number[]): Hung {
  const count = at.length / 3;
  const [cells, isLarge, taken] = [new Int32Array(count).fill(-1), new Uint8Array(count), new Uint8Array(grid.cells)];
  for (const game of large) {
    const cell = roomForLarge(grid, taken, at.subarray(game * 3, game * 3 + 3));
    if (cell === null) continue;
    for (const one of cellsOfLarge(grid, cell)) taken[one] = 1;
    cells[game] = cell;
    isLarge[game] = 1;
  }
  const small = Int32Array.from([...cells.keys()].filter((game) => cells[game] === -1));
  // What is left over stays empty near the poles, where nobody lingers.
  const free = [...taken.keys()].filter((cell) => taken[cell] === 0).toSorted((a, b) => Math.abs(ground[a * 3 + 1]!) - Math.abs(ground[b * 3 + 1]!));
  if (free.length < small.length) throw new Error("The planet is too small for its games.");
  halve(small, Int32Array.from(free.slice(0, small.length)), at, ground, cells);
  return { cells, isLarge };
}

/** The nearest four cells in one ring that are still free. */
function roomForLarge(grid: Grid, taken: Uint8Array, wish: Float64Array): number | null {
  const lat = Math.asin(Math.min(1, Math.max(-1, wish[1]!)));
  const lon = (Math.atan2(wish[0]!, wish[2]!) + 2 * Math.PI) % (2 * Math.PI);
  const edge = Math.min(AWAY_FROM_POLE, Math.floor((grid.rings.length - 1) / 2));
  const home = (Math.PI / 2 - lat) / (grid.height * ROWS) - 0.5;
  let best: { cell: number; away: number } | null = null;
  for (let ring = edge; ring < grid.rings.length - edge; ring += 1) {
    const { wide } = grid.rings[ring]!;
    const up = Math.abs(ring - home) * grid.height * ROWS;
    if (best && up >= best.away) continue;
    const middle = Math.round((lon / (2 * Math.PI)) * wide - 1);
    const across = (2 * Math.PI * Math.cos(Math.PI / 2 - grid.height * ROWS * (ring + 0.5))) / wide;
    for (let step = 0; step < Math.min(wide, LOOKS_AT); step += 1) {
      const column = middle + (step % 2 === 0 ? step / 2 : -(step + 1) / 2);
      const away = Math.hypot(up, Math.ceil(step / 2) * across);
      if (best && away >= best.away) break;
      const cell = numberOf(grid, { ring, row: 0, column });
      if (wide > 2 && cellsOfLarge(grid, cell).every((one) => taken[one] === 0)) {
        best = { cell, away };
        break;
      }
    }
  }
  return best?.cell ?? null;
}

/** Games and cells are spread evenly, so halving both again and again brings every game to a cell nearby. */
function halve(games: Int32Array, free: Int32Array, at: Float64Array, ground: Float64Array, cells: Int32Array): void {
  if (games.length === 0) return;
  if (games.length === 1) {
    cells[games[0]!] = free[0]!;
    return;
  }
  const spans = [0, 1, 2].map((k) => {
    let [low, high] = [Infinity, -Infinity];
    for (const cell of free) [low, high] = [Math.min(low, ground[cell * 3 + k]!), Math.max(high, ground[cell * 3 + k]!)];
    return high - low;
  });
  const along = spans.indexOf(Math.max(...spans));
  const sorted = (list: Int32Array, from: Float64Array) => {
    const order = orderOf(Float64Array.from(list, (one) => from[one * 3 + along]!));
    return Int32Array.from(order, (index) => list[index]!);
  };
  const [left, right] = [sorted(games, at), sorted(free, ground)];
  const middle = left.length >> 1;
  halve(left.subarray(0, middle), right.subarray(0, middle), at, ground, cells);
  halve(left.subarray(middle), right.subarray(middle), at, ground, cells);
}

/** For each cell of a cover the covers around it, as numbers of games. The larger ones have more. */
export function neighboursOf(grid: Grid, { cells, isLarge }: Hung): Int32Array[] {
  const holder = new Int32Array(grid.cells).fill(-1);
  for (const [game, cell] of cells.entries()) for (const one of isLarge[game] ? cellsOfLarge(grid, cell) : [cell]) holder[one] = game;
  return [...cells].map((cell, game) => {
    const found = new Set<number>();
    for (const one of isLarge[game] ? cellsOfLarge(grid, cell) : [cell]) for (const near of cellsAround(grid, one)) if (holder[near]! >= 0 && holder[near] !== game) found.add(holder[near]!);
    return Int32Array.from(found);
  });
}

/** The cells that touch one, up to so many steps away. */
export function cellsAround(grid: Grid, cell: number, steps = 1): number[] {
  const { ring, row, column } = cellAt(grid, cell);
  const line = ring * ROWS + row;
  const share = (column + 0.5) / grid.rings[ring]!.wide;
  const found = new Set<number>();
  for (let down = -steps; down <= steps; down += 1) {
    const other = line + down;
    if (other < 0 || other >= grid.rings.length * ROWS) continue;
    const to = Math.floor(other / ROWS);
    const { wide } = grid.rings[to]!;
    const middle = Math.floor(share * wide);
    const reach = Math.min(steps, Math.floor((wide - 1) / 2));
    for (let right = -reach; right <= reach; right += 1) found.add(numberOf(grid, { ring: to, row: other % ROWS, column: middle + right }));
  }
  found.delete(cell);
  return [...found];
}

/** So many tries for each game. */
const TRIES = 420;
const FURTHEST = 9;

/** Covers of the same size trade places wherever that brings both of them nearer to games like them. */
export async function trade(grid: Grid, hung: Hung, arrows: Arrows): Promise<void> {
  const { cells, isLarge } = hung;
  const count = cells.length;
  const beside = neighboursOf(grid, hung);
  if (count < 3) return;
  const next = chance(4);
  /** Which game hangs where a game hung first. */
  const holder = Int32Array.from(cells.keys());
  const gain = (place: number, other: number) => {
    const [here, there] = [holder[place]!, holder[other]!];
    let sum = 0;
    for (const near of beside[place]!) if (near !== other) sum += alike(arrows, there, holder[near]!) - alike(arrows, here, holder[near]!);
    return sum;
  };
  for (let attempt = 0; attempt < count * TRIES; attempt += 1) {
    if (attempt % 200_000 === 0) await breathe();
    const place = Math.floor(next() * count);
    let other = place;
    const steps = 1 + Math.floor(next() * FURTHEST);
    for (let step = 0; step < steps; step += 1) other = beside[other]![Math.floor(next() * beside[other]!.length)] ?? other;
    // Few covers are large, so the way goes on until it comes to one.
    if (isLarge[place]) for (let step = 0; step < 24 && (!isLarge[other] || other === place); step += 1) other = beside[other]![Math.floor(next() * beside[other]!.length)] ?? other;
    if (place === other || isLarge[place] !== isLarge[other]) continue;
    if (gain(place, other) + gain(other, place) > 1e-4) [holder[place], holder[other]] = [holder[other]!, holder[place]!];
  }
  const before = cells.slice();
  for (const [place, game] of holder.entries()) cells[game] = before[place]!;
}

/** How far games hang from where they want to be, as angles. Covers of the same size trade places until that gets no shorter. */
export async function bringHome(grid: Grid, ground: Float64Array, hung: Hung, at: Float64Array): Promise<void> {
  const { cells, isLarge } = hung;
  const beside = neighboursOf(grid, hung);
  const holder = Int32Array.from(cells.keys());
  const away = (game: number, cell: number) => {
    let sum = 0;
    for (let k = 0; k < 3; k += 1) sum += (at[game * 3 + k]! - ground[cell * 3 + k]!) ** 2;
    return sum;
  };
  for (let round = 0; round < 12; round += 1) {
    await breathe();
    let traded = 0;
    for (let place = 0; place < cells.length; place += 1) {
      for (const other of beside[place]!) {
        if (isLarge[place] !== isLarge[other]) continue;
        const [one, two] = [holder[place]!, holder[other]!];
        if (away(one, cells[other]!) + away(two, cells[place]!) < away(one, cells[place]!) + away(two, cells[other]!) - 1e-9) {
          [holder[place], holder[other]] = [two, one];
          traded += 1;
        }
      }
    }
    if (traded === 0) break;
  }
  const before = cells.slice();
  for (const [place, game] of holder.entries()) cells[game] = before[place]!;
}
