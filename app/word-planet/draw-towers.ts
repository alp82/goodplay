import { partOf, secretOf, shownOn, TOWER } from "./draw-lots.ts";
import { TO_WHEELS } from "./look.ts";
import { orderOf } from "./moons/ball.ts";
import type { CoverLook } from "./paint/looks.ts";
import { clamp, type Point, smooth } from "./play.ts";
import type { Round } from "./round.ts";
import { FIVE, GAP } from "./sizes.ts";

const [ONE, BOTH] = [[1], [-1, 1]];
/** A word with this many games has a wall that goes on for ever. Fewer stand together. */
const MANY = 34;
/** Which of a column's games stands in this line. Next to the middle the upper two come first: they move over from the narrow tower without crossing another one. */
const lineOf = (column: number, line: number, rows: number) => (column === 1 && rows === 3 ? (line + 2) % 3 : line);
/** Columns count from the middle outwards: 0, 1, -1, 2, -2 … */
const rankOf = (column: number) => (column <= 0 ? -2 * column : 2 * column - 1);

/** One word's tower in one picture: where it stands, how large and how bright it is. */
interface Tower {
  own: number;
  /** How far it is turned from the front. */
  base: number;
  size: number;
  look: CoverLook;
}

/** The towers of the words, side by side, and the open one in the middle. */
export function drawTowers(round: Round, since: number, alpha: number): void {
  const { play, look: { r }, v } = round;
  const here = round.wheel.at;
  if (v === 1) round.peeks.clear();
  const slow = 1 - Math.exp(-since / 110);
  const middle = Math.round(here);
  // The one in the middle lies on top.
  for (let far = Math.ceil(round.reach(round.pitch * 0.6) + 0.5); far >= 0; far -= 1) for (const side of far === 0 ? ONE : BOTH) {
    const k = middle + side * far;
    const own = round.wordAt(k);
    const grown = growing(round, own, slow);
    if (round.tower.full > 0 && Math.abs(round.turnOf(own)) * r - round.tower.half > play.wide * 0.6) continue;
    const g = v < 1 ? 0 : round.tower.openAt(k - here);
    const isLit = round.isLit(own);
    const tower: Tower = {
      own, base: v < 1 ? round.onWheels(own) / r : round.turnOf(own), size: round.pitch * (1 + 0.16 * grown * (1 - g)) * (1 - 0.42 * round.low),
      look: { light: 0.97 + 0.08 * grown, glow: (isLit ? 0.4 * grown : 0) + (round.litWord === own ? 0.5 * (1 - g) : 0), alpha, blur: round.moved, secret: secretOf(round, own) },
    };
    if (g > 0) drawWide(round, tower, g);
    else drawNarrow(round, tower, k - here);
  }
}

/** How much larger a word's tower is because it shines or a pointer lies on it, from 0 to 1. It changes softly. */
function growing(round: Round, own: number, slow: number): number {
  const isLit = round.isLit(own) ? 1 : 0;
  const before = round.grown.get(own) ?? isLit;
  const grown = before + (isLit + (round.hover === own || round.litWord === own ? 0.22 : 0) - before) * slow;
  if (grown > 0.003) round.grown.set(own, grown);
  else round.grown.delete(own);
  return Math.min(1, grown);
}

function drawNarrow(round: Round, { own, base, size, look }: Tower, o: number): void {
  const { v, look: { s, r } } = round;
  const games = round.games(own);
  const shown = v < 1 ? shownOn(round, round.landAt[own]!) : -1;
  const off = v < 1 ? round.offV(own) : 0;
  // Those that stand beside an open one lean away from it.
  const lean = round.tower.leanAt(o);
  for (let j = Math.min(games.length, TOWER.length) - 1; j >= 0; j -= 1) {
    const slot = TOWER[j]!;
    let [y, w, seen] = [slot.y * size + (slot.w * size) / 1.5 + 4 * s, slot.w * size, 1];
    if (v < 1) {
      // The largest one comes down from the edge of its group. All others grow out behind it.
      if (shown >= 0 ? own === shown && j < round.blocks[round.landAt[own]!]!.lots.length : j === 0 && round.lotOf[own]! >= 0) continue;
      const e = j === 0 ? partOf(v, TO_WHEELS.first, 0.16 * off) : partOf(v, TO_WHEELS.rest, 0.12 * off + 0.02 * j);
      if (e < 0.01) continue;
      seen = smooth(0, 0.5, e);
      w *= 0.45 + 0.55 * e;
      y = j === 0 ? y * e + (1 - e) * size * 0.2 : y * (0.5 + 0.5 * e);
    }
    const x = slot.x * size + y * lean;
    putAt(round, { own, game: games[j]! }, { x: base + x / r, y: y - slot.x * size * lean, w }, { ...look, alpha: seen * (look.alpha ?? 1), shadow: smooth(30, 80, w) }, lean);
  }
}

/** Puts a cover above the edge, `x` as an angle, unless nobody would see it. */
function putAt(round: Round, { own, game }: { own: number; game: number }, { x, y, w }: Point & { w: number }, look: CoverLook, lean = 0): void {
  if ((look.alpha ?? 1) < 0.02) return;
  const { play } = round;
  const at = round.spotAt(x, y);
  if (at.x < -w || at.x > play.wide + w || at.y > play.deep + w || at.y < -w) return;
  play.put(game, at.x, at.y, w, { ...look, turn: at.turn + lean, word: round.words[own]!.at });
}

/** What is the same for all covers of a tower that opens. */
interface Wall extends Tower {
  g: number;
  games: number[];
  isFew: boolean;
  /** It is that of a moon, which has its games in another order (`moons/ball.ts`). */
  isMoon: boolean;
  rows: number;
  /** So many rows more than three the window holds. */
  above: number;
  /** How far one is from the next, across and down, and how far they reach to each side. */
  across: number;
  down: number;
  reach: number;
  roll: number;
}

function wallOf(round: Round, tower: Tower, g: number): Wall {
  const { look: { s }, tower: { full, tile, half } } = round;
  const { own } = tower;
  const known = round.rolled(own);
  const isFew = round.countOf(own) < MANY;
  const [rows, isMoon] = [round.rowsOf(own), round.guest?.k === own];
  const [across, down] = [tile * (1 + GAP), tile / 0.75 + tile * GAP];
  // As many rows above the third as the window holds.
  const rise = Math.max(0, round.edge.y - 4 * s - rows * down);
  const rolls = known ? Math.min(tile * 2, Math.abs(known.wheel.speed) * 0.0167 * across) * full : 0;
  return {
    ...tower, g, games: known?.games ?? round.games(own), isFew, isMoon, rows, across, down, reach: half - tile / 2, roll: known ? known.wheel.at * full : 0,
    above: isFew || full === 0 || round.isLow ? 0 : Math.min(isMoon ? 2 : 3, Math.ceil(rise / down)), look: { ...tower.look, blur: round.moved + rolls },
  };
}

/** The games of one word, from its narrow tower to a wall that goes on. A column that has no room yet stands behind the outermost one, and comes out from there. */
function drawWide(round: Round, tower: Tower, g: number): void {
  const { swap } = round;
  const wall = wallOf(round, tower, g);
  const { own, isFew, rows, across } = wall;
  const by = swap.k === tower.own && swap.t < 1 ? swap.by : null;
  for (let far = Math.ceil(wall.reach / across) + 1; far >= 0; far -= 1) for (const side of far === 0 ? ONE : BOTH) {
    const c = Math.round(wall.roll) + side * far;
    // Few games stand together, on the wall as well. And some are hidden behind the one before them.
    if ((isFew && rankOf(c) * rows >= wall.games.length) || Math.abs(c - wall.roll) * across > wall.reach + across) continue;
    for (let line = rows + wall.above - 1; line >= 0; line -= 1) {
      const index = indexOf(wall, c, line);
      if (index === null) continue;
      const place = placeOf(round, wall, { c, far, side, line, index });
      const look = { ...wall.look, alpha: place.seen * (tower.look.alpha ?? 1), shadow: smooth(30, 80, place.w) };
      const at = { x: tower.base + place.x / round.look.r, y: place.y, w: place.w };
      const old = by === null ? null : indexOf(wall, c + by, line, true);
      if (old !== null) putAt(round, { own, game: wall.games[old % wall.games.length]! }, at, look);
      putAt(round, { own, game: wall.games[index % wall.games.length]! }, at, old === null ? look : { ...look, shadow: 0, alpha: look.alpha * swap.t });
    }
  }
}

/** Which game stands in this line of a column, the best one in the middle on the ground. Null when there is none. */
function indexOf({ games: { length: all }, isFew, isMoon, rows }: Wall, c: number, line: number, isAny = false): number | null {
  const isMore = line >= rows;
  const own = isMore ? rankOf(c) * 2 + line - rows + Math.floor(all * 0.45) : rankOf(c) * rows + lineOf(c, line, rows);
  const index = isMoon ? orderOf(rankOf(c), rows - 1 - line, { all, rows }) : own;
  return !isAny && index >= all && (isFew || (all < 40 && !isMore)) ? null : index;
}

function placeOf(round: Round, { g, games, size, rows, above, across, down, reach, roll }: Wall, { c, far, side, line, index }: { c: number; far: number; side: number; line: number; index: number }): Point & { w: number; seen: number } {
  const { tower: { full, tile }, look: { s } } = round;
  const wish = (c - roll) * across;
  const isMore = line >= rows;
  // The one in the middle stands behind nobody, also while the wall rolls.
  const isOut = far === 0 ? across : Math.abs(clamp(wish, -reach, reach)) - Math.abs(clamp(wish - Math.sign(wish) * across, -reach, reach));
  const place = {
    x: clamp(wish, -reach, reach), w: tile,
    // The rows above come out from behind the highest one.
    y: 4 * s + Math.min(line * down, (rows - 1) * down + (above > 0 ? full * (above + 0.2) * down : 0)) + tile / 1.5,
    // One that comes out from behind another one is only there when most of it can be seen. So no cover ever looks cut.
    seen: smooth(0.72 * across, across, isOut + (far <= FIVE >> 1 ? across : 0)),
  };
  if (isMore) {
    const up = full * (above + 0.2);
    place.seen *= smooth(0.72, 1, Math.min(line - rows + 1, up) - Math.min(line - rows, up));
  }
  if (g === 1) return place;
  // All others come out from behind those of the narrow tower.
  const slot = !isMore && index < Math.min(TOWER.length, games.length) ? TOWER[index] : undefined;
  const from = slot ?? { x: 0.2 * clamp(c, -1, 1), y: line === 0 ? 0.1 : line === 1 ? 1.16 : 1.73, w: line === 0 ? 0.6 : 0.38 };
  const [x0, y0, w0] = [from.x * size, from.y * size + (from.w * size) / 1.5 + 4 * s, from.w * size];
  [place.x, place.y, place.w] = [x0 + (place.x - x0) * g, y0 + (place.y - y0) * g, w0 + (place.w - w0) * g];
  if (slot) return place;
  if (far === 0) return { ...place, seen: place.seen * smooth(0, 0.03, g) };
  const before = TOWER[rankOf(c - side) * rows + lineOf(c - side, line, rows)];
  const start = (before?.x ?? 0.2 * clamp(c - side, -1, 1)) * size;
  const free = Math.abs(place.x - (start + (clamp(wish - side * across, -reach, reach) - start) * g)) / place.w;
  return { ...place, seen: place.seen * smooth(0.76, 1 + 0.8 * GAP, free) };
}
