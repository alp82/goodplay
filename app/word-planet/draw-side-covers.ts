import type { OnFace } from "./columns.ts";
import { partOf, secretOf } from "./draw-lots.ts";
import { atSeam, FROM_PLANET, TO_WHEELS } from "./look.ts";
import type { CoverLook } from "./paint/looks.ts";
import { clamp, mix, smooth } from "./play.ts";
import type { Side } from "./side.ts";
import { ACROSS, ON_EDGE, SMALL } from "./sizes.ts";

const [ONE, BOTH] = [[1], [-1, 1]];
/** On the way to the rows the first cover of a word comes, and then those behind it. */
const [FIRST, REST] = [[0.04, 0.46], [0.16, 0.6]] as const;
/** So many covers stand in the row of a word. */
const IN_ROW = 4;
/** A word with this many games has a wall that goes on for ever. */
const MANY = 34;

/** The covers at the planet's right side: on its face, at its edge, in the rows of the words, and as a wall. */
export function drawSideCovers(side: Side, alpha: number): void {
  if (side.v > 0) drawRows(side, alpha);
  if (side.v < 1) drawStones(side, alpha);
}

/** How far out from the edge the covers of a row stand. */
const rowX = (side: Side, j: number) => (7 + (j + 0.5) * (SMALL + 5)) * side.scale;

/** The covers on the planet, which go to their groups at its edge, and then to the rows of their words. */
function drawStones(side: Side, alpha: number): void {
  const { u, v, look: { long, s }, n } = side;
  if (v > 0) side.lookFrom();
  const here = side.unit(side.wheel.at);
  const way = { here, eye: side.inColumns(side.along(side.eye)), scale: Math.min(1, long / (side.span * s)) * s, reach: side.reach(320), alpha };
  for (const own of side.face) {
    if (u === 1 && own.lot < 0) continue;
    const block = side.blocks[side.landAt[own.k]!]!;
    if (v === 0 && Math.abs(side.near(side.inColumns(own.x) - here)) > way.reach + (block.long * n) / side.span + 12) continue;
    drawStone(side, own, way);
  }
}

interface Way {
  here: number;
  eye: number;
  scale: number;
  reach: number;
  alpha: number;
}
function drawStone(side: Side, { k, nth, x, down, w, lot, isLate }: OnFace, { here, eye, scale, reach, alpha }: Way): void {
  const { u, v, look, play, pitch } = side;
  const { r } = look;
  const game = side.games(k)[nth];
  if (game === undefined) return;
  const far = side.inColumns(x);
  const block = side.blocks[side.landAt[k]!]!;
  const spot = lot < 0 ? null : block.lots[lot]!;
  const e = u === 1 ? 1 : partOf(u, FROM_PLANET.rise, 0.42 * Math.min(0.5, -down) + 0.1 * side.offU(far, eye));
  let [o, along, high, wide, seen] = [far, 0, down * r, w * r, isLate ? smooth(0.16, 0.42, u) : 1];
  if (spot) {
    const own = side.inColumns(block.start + block.long / 2 + spot.x);
    o += (own - o) * e;
    high = mix(high, (8 + (spot.row + 0.5) * ACROSS) * scale, e);
    wide = mix(wide, ON_EDGE * scale, e);
    if (v > 0) {
      const f = partOf(v, TO_WHEELS.grow, 0.2 * side.offV(k));
      along = mix(side.fromColumns(own), side.onWheels(k), f);
      high = mix(high, rowX(side, 0), f);
      wide = mix(wide, SMALL * side.scale, f);
    }
  } else {
    const gone = smooth(0.06, 0.3, u);
    seen *= 1 - gone;
    wide *= 1 - 0.4 * gone;
  }
  const turn = v > 0 ? along / r : (side.near(o - here) * pitch) / r;
  if (seen * alpha < 0.01 || Math.abs(turn) * r > reach * pitch) return;
  seen *= atSeam(look, turn);
  const at = side.out(turn, high);
  const d = 1 + down;
  const ball = 0.56 + 0.6 * Math.max(0, Math.cos(turn + 2) * d * 0.62 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.78);
  play.put(game, at.x, at.y, wide, { turn: at.turn, alpha: seen * alpha * side.air(at.y - wide * 0.58), light: mix(ball, 0.96, e), shadow: 0.2 + 0.5 * e, secret: secretOf(side, k) });
}

function drawRows(side: Side, alpha: number): void {
  const { v, look: { r }, tower, play } = side;
  const here = side.wheel.at;
  const middle = Math.round(here);
  // The one in the middle lies on top.
  for (let far = Math.ceil(side.reach(side.pitch) + 0.5); far >= 0; far -= 1) for (const way of far === 0 ? ONE : BOTH) {
    const k = middle + way * far;
    const own = side.wordAt(k);
    const o = k - here;
    if (tower.full > 0 && Math.abs(o) > 1.7) continue;
    const along = v < 1 ? side.onWheels(own) : side.turnOf(own) * r;
    if (Math.abs(along) > play.tall * 0.75 + tower.half) continue;
    const g = v < 1 ? 0 : tower.openAt(o);
    const light = mix(0.8, 1, Math.max(smooth(1, 0.2, Math.abs(o)), tower.full)) * mix(1, 0.92, 1 - v);
    if (g > 0) drawOpen(side, { own, along, g }, { light, alpha });
    else drawRow(side, own, along / r, { light, alpha });
  }
}

function drawRow(side: Side, own: number, turn: number, look: { light: number; alpha: number }): void {
  const { v, play, scale: s } = side;
  const games = side.games(own);
  const off = v < 1 ? side.offV(own) : 0;
  for (let j = Math.min(games.length, IN_ROW) - 1; j >= 0; j -= 1) {
    let [x, w, seen] = [rowX(side, j), SMALL * s, 1];
    if (v < 1) {
      if (j === 0 && side.lotOf[own]! >= 0) continue;
      const e = j === 0 ? partOf(v, FIRST, 0.16 * off) : partOf(v, REST, 0.12 * off + 0.03 * j);
      if (e < 0.01) continue;
      // All others come out from behind the first one.
      x = mix(rowX(side, 0), x, e);
      w *= 0.6 + 0.4 * e;
      seen = smooth(0, 0.5, e);
    }
    const at = side.out(turn, x);
    play.put(games[j]!, at.x, at.y, w, { turn: at.turn, light: look.light, alpha: seen * look.alpha * side.air(at.y - w * 0.58), shadow: 0.6, secret: secretOf(side, own) });
  }
}

/** One word's games, from its row to two rows more, and from there to a wall that goes on upwards and downwards. */
function drawOpen(side: Side, { own, along, g }: { own: number; along: number; g: number }, look: { light: number; alpha: number }): void {
  const { look: { front, r }, tower: { full, tile }, scale: s, swap, across } = side;
  const known = side.rolled(own);
  const { x: ex, y: ey, turn } = { ...side.out(along / r, 0) };
  // Before the wall it goes along the ground, which has turned by then.
  const [ax, ay] = [Math.cos(front) * along, Math.sin(front) * along];
  const slim = SMALL * s;
  drawWall(side, known?.games ?? side.games(own), {
    ...look, roll: known ? known.wheel.at * full : 0, isFew: side.countOf(own) < MANY, most: full > 0 ? 6 : 1,
    by: swap.k === own && swap.t < 1 ? swap.by : 0, secret: secretOf(side, own), blur: side.moved * smooth(0.85, 1, full),
    place(j, c, out) {
      const first = rowX(side, j);
      const row = full > 0 ? c : clamp(c, -1, 1);
      const [x1, y1] = [ex + 7 * s + (j + 0.5) * (tile + 6 * s), ey + row * across];
      const [x2, y2] = [12 * s + (j + 0.5) * (tile + 6 * s) + ax, side.wallY + c * across + ay];
      out.x = mix(ex + Math.cos(turn) * first, mix(x1, x2, full), g);
      out.y = mix(ey + Math.sin(turn) * first, mix(y1, y2, full), g);
      out.w = mix(slim, tile, g);
      // Those above and below come when they have a place of their own, so that none looks cut.
      const more = Math.abs(c) > 1.5 ? smooth(0, 0.3, full) : 1;
      out.seen = Math.abs(c) > 0.5 ? more * smooth(0.74, 1, (g * across * 0.75) / out.w) : more;
      out.turn = turn * (1 - g);
    },
  });
}

interface Tile {
  x: number;
  y: number;
  w: number;
  seen: number;
  turn: number;
}
export interface WallLook {
  roll: number;
  alpha: number;
  light: number;
  /** Few games stand together, and many go on for ever. */
  isFew: boolean;
  /** So many rows are drawn to each side. */
  most: number;
  /** While games that were rolled far away come back: from how many rows away. */
  by: number;
  /** Whether these words give something away (`secrets.ts`). */
  secret: number;
  /** By how many pixels it went aside in this picture. */
  blur?: number;
  place(j: number, c: number, out: Tile): void;
}
const tile: Tile = { x: 0, y: 0, w: 0, seen: 1, turn: 0 };
/** Three beside each other, the best ones in the row that one begins at. */
const indexOf = (c: number, j: number) => (c <= 0 ? -2 * c : 2 * c - 1) * 3 + j;

export function drawWall(side: Side, games: number[], { roll, alpha, light, isFew, most, by, secret, blur = 0, place }: WallLook): void {
  const { play, scale: s } = side;
  const full = Math.max(side.tower.full, side.walled);
  const all = games.length;
  if (all === 0) return;
  const from = Math.round(roll);
  for (let far = most; far >= 0; far -= 1) for (const way of far === 0 ? ONE : BOTH) for (let j = 2; j >= 0; j -= 1) {
    const c = from + way * far;
    const index = indexOf(c, j);
    if ((isFew || all < 40) && index >= all) continue;
    place(j, c - roll, tile);
    const { x, y, w, turn } = tile;
    if (y < -w || y > play.deep + w || x - w > play.wide || x < -w) continue;
    // A row that rolls away under the page's head stays until it is almost gone, so that no dark strip opens there. Below moons it goes sooner, because one sees past them.
    const seen = alpha * tile.seen * side.air(y + mix(-w * 0.55, w * 0.667 - (40 + 62 * side.crown) * s, full));
    if (seen < 0.02) continue;
    const look: CoverLook = { turn, light, alpha: seen, shadow: 0.7, secret, blur };
    if (by !== 0) play.put(games[indexOf(c + by, j) % all]!, x, y, w, look);
    play.put(games[index % all]!, x, y, w, by === 0 ? look : { ...look, shadow: 0, alpha: seen * side.swap.t });
  }
}
