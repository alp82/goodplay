import type { Look } from "../look.ts";
import { mix, type Play, smooth } from "../play.ts";
import { GAP } from "../sizes.ts";
import { seamOn } from "../wall-seam.ts";
import type { Color } from "../paint/looks.ts";
import type { Wall } from "../walls.ts";
import type { Orb } from "./moon.ts";

/** The arc on which the games of any word stand before their wall, how wide a cover is there, and how far these have gone to it. */
export interface Arc {
  look: Look;
  tile: number;
  e: number;
  color: Color;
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
/** One cover of it: how far its column is from the middle, in columns, its line, how far it is along its ground, and how much of it is there. */
interface One {
  o: number;
  line: number;
  u: number;
  v: number;
  alpha: number;
}
/** What is the same for all of them. */
interface Ground extends Orb {
  wide: number;
  blur: number;
  light: number;
  secret: number;
  arc: Arc | undefined;
}
function putOne(play: Play, { x, y, r, wide, blur, light, secret, arc }: Ground, game: number | undefined, { o, line, u, v, alpha }: One): void {
  if (game === undefined) return;
  const e = arc?.e ?? 0;
  if (e < 0.12) play.glass.tile(game, u, v, wide, { alpha: alpha * (1 - smooth(0.04, 0.12, e)), blur, light, shadow: 0.5, secret });
  if (!arc || e === 0 || line < 0) return;
  const { look, tile } = arc;
  const far = Math.hypot(u, v) / r;
  const by = far < 0.0001 ? 1 : Math.sin(Math.min(far, 1.5708)) / far;
  const turn = (o * tile * (1 + GAP)) / look.r;
  const high = look.r + 4 * look.s + (line + 0.5) * (tile / 0.75) + line * tile * GAP;
  const to = { x: look.x + Math.sin(turn) * high, y: look.y - Math.cos(turn) * high };
  // Those from behind its limb only come when they have a place to stand.
  const free = 1 - smooth(0.8, 1.02, far) * (1 - smooth(0.45, 0.85, e));
  const [fx, fy, fw] = [x + u * by, y + v * by, wide * by];
  play.put(game, fx + (to.x - fx) * e, fy + (to.y - fy) * e, fw + (tile - fw) * e, { turn: turn * e, alpha: alpha * free * smooth(0, 0.05, e), blur, light, shadow: 0.5 + 0.5 * e, secret });
}

/** The games of a wall on the ground of a round world. It goes round to both sides, and before its wall each cover goes to its place on the arc. */
export function drawBall(play: Play, wall: Wall, { x, y, r }: Orb, { now, w, alpha, round = 1, foot = 1, sway = 0, light = 1, secret, arc }: BallLook): void {
  const { games, wheel, isFew, ball: loop } = wall;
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
  const ground: Ground = { x, y, r, wide, blur, light, secret, arc };
  play.glass.ball({ x, y, r, round });
  const from = Math.round(at);
  for (let col = from - reach; col <= from + reach; col += 1) {
    if (!loop.has(col, at)) continue;
    // Only the wall has a gap where it begins again.
    const o = mix(col - at, loop.from(col, at), e) - loop.middle;
    for (let row = -3; row <= 3; row += 1) {
      const { game, line } = loop.onBall(col, row);
      putOne(play, ground, games[game ?? -1], { o, line, u: o * across, v: (row + (loop.rows === 2 ? 0.5 : 0)) * down, alpha: line < 0 && row > 0 ? seen * foot : seen });
    }
  }
  drawSeam(play, wall, arc, { at, alpha: seen * smooth(0.5, 1, e) });
}
/** Where its wall begins again. */
function drawSeam(play: Play, { ball: loop }: Wall, arc: Arc | undefined, { at, alpha }: { at: number; alpha: number }): void {
  const seam = loop.seam(at);
  if (!arc || seam === null) return;
  const [{ look }, long] = [arc, (loop.rows + loop.above) * arc.tile * (1 / 0.75 + GAP)];
  const turn = (seam * arc.tile * (1 + GAP)) / look.r;
  const high = look.r + 4 * look.s + long / 2;
  seamOn(play.glass, { x: look.x + Math.sin(turn) * high, y: look.y - Math.cos(turn) * high, turn }, { long, s: look.s, color: arc.color, alpha });
}
