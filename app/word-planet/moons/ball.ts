import type { Look } from "../look.ts";
import { type Play, smooth } from "../play.ts";
import { GAP } from "../sizes.ts";
import type { Wall } from "../walls.ts";
import type { Orb } from "./moon.ts";

/** The arc on which the games of any word stand before their wall, how wide a cover is there, and how far these have gone to it. */
export interface Arc {
  look: Look;
  tile: number;
  e: number;
}
export interface BallLook {
  now: number;
  /** How wide a cover is in the middle. */
  w: number;
  alpha: number;
  /** How round its light makes it. */
  round?: number;
  /** How much of the row below the third is there. */
  foot?: number;
  sway?: number;
  light?: number;
  secret: number;
  arc?: Arc;
}
/** Which row holds the best game of a column. */
const LINES = [1, 0, 2];
/** Which game stands there: in the how manieth column from the middle, and in which row from above. Above the first row and below the last one it goes on with others. */
export const orderOf = (nth: number, row: number, { all, rows }: { all: number; rows: number }): number =>
  row < 0 || row >= rows ? nth * 4 + ((row + 2) % 4) + Math.floor(all * 0.45) : nth * rows + (rows === 3 ? LINES[row]! : row);

/** One cover of it: which column and line, how far from the middle along its ground, and how much of it is there. */
interface One {
  col: number;
  line: number;
  u: number;
  v: number;
  alpha: number;
}
/** What is the same for all of them. */
interface Ground extends Orb {
  wide: number;
  /** Where its wheel stands. */
  at: number;
  blur: number;
  light: number;
  secret: number;
  arc: Arc | undefined;
}
function putOne(play: Play, { x, y, r, wide, at, blur, light, secret, arc }: Ground, game: number, { col, line, u, v, alpha }: One): void {
  const e = arc?.e ?? 0;
  if (e < 0.12) play.glass.tile(game, u, v, wide, { alpha: alpha * (1 - smooth(0.04, 0.12, e)), blur, light, shadow: 0.5, secret });
  if (!arc || e === 0 || line < 0) return;
  const { look, tile } = arc;
  const far = Math.hypot(u, v) / r;
  const by = far < 0.0001 ? 1 : Math.sin(Math.min(far, 1.5708)) / far;
  const turn = ((col - at) * tile * (1 + GAP)) / look.r;
  const high = look.r + 4 * look.s + (line + 0.5) * (tile / 0.75) + line * tile * GAP;
  const to = { x: look.x + Math.sin(turn) * high, y: look.y - Math.cos(turn) * high };
  // Those from behind its limb only come when they have a place to stand.
  const free = 1 - smooth(0.8, 1.02, far) * (1 - smooth(0.45, 0.85, e));
  const [fx, fy, fw] = [x + u * by, y + v * by, wide * by];
  play.put(game, fx + (to.x - fx) * e, fy + (to.y - fy) * e, fw + (tile - fw) * e, { turn: turn * e, alpha: alpha * free * smooth(0, 0.05, e), blur, light, shadow: 0.5 + 0.5 * e, secret });
}

/** The games of a wall on the ground of a round world. It rolls to both sides for as long as there are any, and before its wall each cover goes to its place on the arc. */
export function drawBall(play: Play, wall: Wall, { x, y, r }: Orb, { now, w, alpha, round = 1, foot = 1, sway = 0, light = 1, secret, arc }: BallLook): void {
  const { games, wheel, isFew } = wall;
  const all = games.length;
  const seen = alpha * wall.shown(now);
  if (all === 0 || seen < 0.01) return;
  const wide = isFew && all <= 8 ? w * 1.22 : w;
  const gap = Math.max(2.5, wide * 0.075);
  const [across, down] = [wide + gap, wide / 0.75 + gap];
  const e = arc?.e ?? 0;
  wheel.rings[0]!.size = arc && e > 0 ? across + (arc.tile * (1 + GAP) - across) * e : across;
  const at = wheel.at + sway;
  const half = Math.min((r * Math.PI) / 2, (play.wide / 2 + Math.abs(x - play.wide / 2)) * 1.25 + wide);
  const reach = Math.ceil(half / across) + 1;
  const blur = Math.min(wide * 2.4, Math.abs(wheel.speed) * across * 0.0167);
  const ground: Ground = { x, y, r, wide, at, blur, light, secret, arc };
  play.glass.ball({ x, y, r, round });
  const from = Math.round(at);
  for (let col = from - reach; col <= from + reach; col += 1) drawColumn(play, ground, wall, { col, across, down, seen, foot });
}

function drawColumn(play: Play, ground: Ground, { games, rows, isFew }: Wall, { col, across, down, seen, foot }: { col: number; across: number; down: number; seen: number; foot: number }): void {
  const all = games.length;
  const nth = col <= 0 ? -2 * col : 2 * col - 1;
  const u = (col - ground.at) * across;
  for (let row = 0; row < rows; row += 1) {
    const index = orderOf(nth, row, { all, rows });
    if ((isFew || all < 40) && index >= all) continue;
    putOne(play, ground, games[index % all]!, { col, line: rows - 1 - row, u, v: (row - (rows - 1) / 2) * down, alpha: seen });
  }
  if (isFew) return;
  // Above and below them it goes on.
  for (const row of [-3, -2, 2, 3]) {
    const alpha = row > 0 ? seen * foot : seen;
    if (alpha > 0.01) putOne(play, ground, games[orderOf(nth, row + 1, { all, rows }) % all]!, { col, line: row < 0 ? 1 - row : -1, u, v: row * down, alpha });
  }
}
