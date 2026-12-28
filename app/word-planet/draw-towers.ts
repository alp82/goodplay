import { partOf, secretOf, shownOn, TOWER } from "./draw-lots.ts";
import { TO_WHEELS } from "./look.ts";
import { colorOf } from "./draw-words.ts";
import { loopOf } from "./hall.ts";
import type { Loop } from "./loop.ts";
import type { CoverLook } from "./paint/looks.ts";
import { clamp, type Point, smooth } from "./play.ts";
import type { Round } from "./round.ts";
import { FIVE, GAP } from "./sizes.ts";
import { plateOn, seamOn } from "./wall-seam.ts";

const [ONE, BOTH] = [[1], [-1, 1]];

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
      own, base: v < 1 ? round.onWheels(own) / r : round.turnOf(own), size: round.narrow * (1 + 0.16 * grown * (1 - g)),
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
      // The largest one comes down from the edge of its group, and so does every other one that stands there. All others grow out behind them.
      if (shown >= 0 ? own === shown && j < round.blocks[round.landAt[own]!]!.lots.length : round.onEdge[own]! & (1 << j)) continue;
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
function putAt(round: Round, { own, game }: { own: number; game: number | undefined }, { x, y, w }: Point & { w: number }, look: CoverLook, lean = 0): void {
  if ((look.alpha ?? 1) < 0.02) return;
  const { play } = round;
  const at = round.spotAt(x, y);
  if (at.x < -w || at.x > play.wide + w || at.y > play.deep + w || at.y < -w) return;
  if (game === undefined) return plateOn(play.glass, { ...at, w }, look.alpha);
  play.put(game, at.x, at.y, w, { ...look, turn: at.turn + lean, word: round.words[own]!.at });
}

/** What is the same for all covers of a tower that opens. */
interface Wall extends Tower {
  g: number;
  games: number[];
  loop: Loop;
  /** It is that of a moon, which has its games in another order. */
  isMoon: boolean;
  /** How far one is from the next, across and down, and how far they reach to each side. */
  across: number;
  down: number;
  reach: number;
  roll: number;
}

function wallOf(round: Round, tower: Tower, g: number): Wall {
  const { tower: { full, tile, half } } = round;
  const { own } = tower;
  const known = round.rolled(own);
  const loop = loopOf(round, own);
  const [across, down] = [tile * (1 + GAP), tile / 0.75 + tile * GAP];
  const rolls = known ? Math.min(tile * 2, Math.abs(known.wheel.speed) * 0.0167 * across) * full : 0;
  return {
    ...tower, g, games: known?.games ?? round.ranked(own), loop, isMoon: round.guest?.k === own, across, down, reach: half - tile / 2, roll: (known?.wheel.at ?? 0) * full,
    look: { ...tower.look, blur: round.moved + rolls },
  };
}

/** The games of one word, from its narrow tower to a wall that goes on. A column that has no room yet stands behind the outermost one, and comes out from there. */
function drawWide(round: Round, tower: Tower, g: number): void {
  const { swap, play, tower: { full } } = round;
  const wall = wallOf(round, tower, g);
  const { own, loop, across, roll } = wall;
  const by = swap.k === tower.own && swap.t < 1 ? swap.by : null;
  for (let far = Math.ceil(wall.reach / across) + 1; far >= 0; far -= 1) for (const side of far === 0 ? ONE : BOTH) {
    const c = Math.round(roll) + side * far;
    // Some are hidden behind the one before them.
    if (!loop.has(c, roll) || Math.abs(wishOf(wall, c, full)) > wall.reach + across) continue;
    for (let line = loop.rows + (full > 0 ? loop.above : 0) - 1; line >= 0; line -= 1) {
      const index = loop.nth(c, line, wall.isMoon);
      if (index === null) continue;
      const place = placeOf(round, wall, { c, far, side, line, index });
      const look = { ...wall.look, alpha: place.seen * (tower.look.alpha ?? 1), shadow: smooth(30, 80, place.w) };
      const at = { x: tower.base + place.x / round.look.r, y: place.y, w: place.w };
      const old = by === null ? null : loop.nth(c + by, line, wall.isMoon);
      if (old !== null) putAt(round, { own, game: wall.games[old] }, at, look);
      putAt(round, { own, game: wall.games[index] }, at, old === null ? look : { ...look, shadow: 0, alpha: look.alpha * swap.t });
    }
  }
  const seam = loop.seam(roll);
  // Further out the walls of other words begin.
  if (seam === null || Math.abs(seam * across) > wall.reach) return;
  const [{ r, s }, long] = [round.look, (loop.rows + loop.above) * wall.down];
  seamOn(play.glass, round.spotAt(tower.base + (seam * across) / r, 4 * s + long / 2), { long, s, color: colorOf(round.words[own]!.area), alpha: smooth(0.6, 1, full) * (tower.look.alpha ?? 1) });
}
/** How far a column is from the middle, if it had all the room that it wants. */
const wishOf = ({ loop, roll, across }: Wall, c: number, full: number) => (loop.from(c, roll) - loop.middle * full) * across;

/** A game follows its cover even if it stands further down the wall. */
function slotOf(round: Round, wall: Wall, index: number) {
  const game = wall.games[index];
  if (game === undefined) return undefined;
  return TOWER[wall.isMoon ? index : round.games(wall.own).indexOf(game)];
}

function placeOf(round: Round, wall: Wall, { c, far, side, line, index }: { c: number; far: number; side: number; line: number; index: number }): Point & { w: number; seen: number } {
  const { tower: { full, tile }, look: { s } } = round;
  const { g, size, loop, across, down, reach } = wall;
  const { rows, above } = loop;
  const wish = wishOf(wall, c, full);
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
  const slot = isMore ? undefined : slotOf(round, wall, index);
  const from = slot ?? { x: 0.2 * clamp(c, -1, 1), y: line === 0 ? 0.1 : line === 1 ? 1.16 : 1.73, w: line === 0 ? 0.6 : 0.38 };
  const [x0, y0, w0] = [from.x * size, from.y * size + (from.w * size) / 1.5 + 4 * s, from.w * size];
  [place.x, place.y, place.w] = [x0 + (place.x - x0) * g, y0 + (place.y - y0) * g, w0 + (place.w - w0) * g];
  if (slot) return place;
  if (index < TOWER.length && !wall.isMoon) return { ...place, seen: place.seen * smooth(0.35, 0.85, g) };
  if (far === 0) return { ...place, seen: place.seen * smooth(0, 0.03, g) };
  const before = slotOf(round, wall, loop.nth(c - side, line) ?? -1);
  const start = (before?.x ?? 0.2 * clamp(c - side, -1, 1)) * size;
  const free = Math.abs(place.x - (start + (clamp(wish - side * across, -reach, reach) - start) * g)) / place.w;
  return { ...place, seen: place.seen * smooth(0.76, 1 + 0.8 * GAP, free) };
}
