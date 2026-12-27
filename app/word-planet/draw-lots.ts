import { BETWEEN, type Best, type Block, LOT, type OnFace } from "./columns.ts";
import { litBy } from "./lanes.ts";
import { atSeam, FROM_PLANET, TO_WHEELS } from "./look.ts";
import type { CoverLook } from "./paint/looks.ts";
import { clamp, smooth } from "./play.ts";
import type { Peek, Round } from "./round.ts";

/** The narrow tower of a word, while many of them stand side by side: the best game below, and four small ones on it. In widths of its room. */
export const TOWER: { x: number; y: number; w: number }[] = [{ x: 0, y: 0, w: 0.84 }, { x: -0.215, y: 1.15, w: 0.405 }, { x: -0.215, y: 1.72, w: 0.405 }, { x: 0.215, y: 1.15, w: 0.405 }, { x: 0.215, y: 1.72, w: 0.405 }];

/** How far something has come, from 0 to 1. `late` says how much later it goes, because it is further from the pointer or belongs to something that goes first. */
export const partOf = (t: number, [from, to]: readonly [number, number], late = 0): number => (t <= 0 ? 0 : t >= 1 ? 1 : smooth(from + late, to + late, t));

/** Which word's games stand on a group while a pointer lies on one of its words, or -1. */
export const shownOn = (round: Round, land: number): number => round.peeks.get(land)?.k ?? -1;

/** What is the same for all covers of one picture. */
interface Way {
  u: number;
  v: number;
  /** How wide a cover on the edge is, and one of a narrow tower. */
  lot: number;
  tower: number;
  here: number;
  eye: number;
  /** How much of the edge is in sight, in units. */
  reach: number;
  now: number;
  alpha: number;
}
/** Where a cover is on its way: how far around in units, or along the edge in pixels, how high and how wide, and how much of it is there. */
interface Place {
  o: number;
  along: number;
  high: number;
  wide: number;
  seen: number;
  /** How far it has come from the planet to its edge. */
  risen: number;
}

/** The covers that lie on the planet, rise to its edge, and become the first ones of the towers there. */
export function drawLots(round: Round, now: number, alpha: number): void {
  const { look: { long, s, z }, u, v } = round;
  const scale = long / round.span / round.closer;
  const way: Way = {
    u, v, now, alpha, tower: round.narrow, here: round.unit(round.wheel.at), eye: round.inColumns(round.along(round.eye)), reach: round.reach(320),
    lot: LOT * round.headroom.covers * Math.min(scale, 1.25 * s) * (z < 3 ? Math.max(1, 0.62 / Math.max(0.2, scale / s)) ** 0.5 : 1),
  };
  if (v > 0) round.lookFrom();
  for (const own of round.face) {
    if (u === 1 && own.lot < 0) continue;
    const block = round.blocks[round.landAt[own.k]!]!;
    // Everything stays within its group, and most groups are out of sight.
    if (v === 0 && Math.abs(round.near(round.inColumns(own.x) - way.here)) > way.reach + (block.long * round.n) / round.span + 12) continue;
    drawOne(round, own, placeOf(round, own, block, way), way);
  }
}

function placeOf(round: Round, { k, nth, x, down, w, lot, isLate }: OnFace, block: Block, { u, v, lot: lotW, eye, tower }: Way): Place {
  const { look: { r } } = round;
  const far = round.inColumns(x);
  const spot = lot < 0 ? null : block.lots[lot]!;
  const e = u === 1 ? 1 : partOf(u, FROM_PLANET.rise, 0.42 * Math.min(0.5, -down) + 0.1 * round.offU(far, eye));
  const place: Place = { o: far, along: 0, high: down * r, wide: w * r, seen: isLate ? smooth(0.16, 0.42, u) : 1, risen: e };
  if (!spot) {
    // It has no place on the edge, so it sinks back into the ground.
    const gone = smooth(0.06, 0.3, u);
    place.seen *= 1 - gone;
    place.wide *= 1 - 0.4 * gone;
    return place;
  }
  const middle = round.inColumns(block.start + block.long / 2);
  const aside = spot.x * (lotW / (LOT * round.headroom.covers)) * squeezed(round, block);
  place.o += (middle + aside / round.pitch - far) * e;
  place.high += ((spot.row + 0.5) * lotW * 1.4 + 4 - place.high) * e;
  place.wide += (lotW - place.wide) * e;
  const f = v === 0 ? 0 : partOf(v, TO_WHEELS.grow, 0.2 * round.offV(k));
  if (spot.row > 0) place.seen *= 1 - round.flat * e * (1 - f);
  if (v > 0) place.along = round.fromColumns(middle) + aside;
  if (f > 0) toTower(round, place, { k, nth, lot, f }, tower);
  return place;
}

/** How much closer the covers of a group stand where it has less room below moons, so that none comes to those of the next group. */
function squeezed({ closer, headroom: { covers } }: Round, { long, lots }: Block): number {
  if (closer === 1) return 1;
  const row = lots.filter((one) => one.row === 0).length * (LOT * covers + BETWEEN);
  return Math.min(1, (long * closer - BETWEEN) / row);
}

/** To the tower of its word. What a pointer lies on already shows one word's games, and these are its tower. */
function toTower(round: Round, place: Place, { k, nth, lot, f }: Best & { lot: number; f: number }, tower: number): void {
  const shown = shownOn(round, round.landAt[k]!);
  const slot = TOWER[shown < 0 ? nth : lot];
  if (!slot) {
    const gone = smooth(...TO_WHEELS.leave, round.v);
    place.seen *= 1 - gone;
    place.wide *= 1 - 0.3 * gone;
    return;
  }
  const wide = slot.w * tower;
  place.along += (round.onWheels(shown < 0 ? k : shown) + slot.x * tower - place.along) * f;
  place.high += (slot.y * tower + wide / 1.5 + 4 * round.look.s - place.high) * f;
  place.wide += (wide - place.wide) * f;
}

function drawOne(round: Round, { k, nth, down, lot }: OnFace, place: Place, { v, here, reach, alpha, now }: Way): void {
  const { play, look } = round;
  const { wide, risen } = place;
  const turn = v > 0 ? place.along / look.r : (round.near(place.o - here) * round.pitch) / look.r;
  if (place.seen * alpha < 0.01 || Math.abs(turn) * look.r > reach * round.pitch) return;
  const seen = alpha * place.seen * atSeam(look, turn);
  const { x, y, turn: all } = round.spotAt(turn, place.high);
  if (x < -wide || y < -wide || x > play.wide + wide || y > play.deep + wide) return;
  const land = round.landAt[k]!;
  // On the planet the light falls on what lies in the lane, and above its edge on the covers that belong to it.
  const [lies, own] = [risen < 1 ? round.lanes.at(all, wide / 2 / (look.r + place.high)) : 0, round.lanes.of(land)];
  const how = { turn: all, alpha: seen, ...litBy((lies + (own - lies) * risen) * (1 - v), lightOf({ turn, down, risen })), shadow: 0.2 + 0.7 * risen, blur: round.moved, secret: secretOf(round, k), word: round.words[k]!.at };
  const peek = lot >= 0 ? round.peeks.get(land) : undefined;
  if (peek) return drawPeek(round, { k, nth, lot, land, peek }, { x, y, wide, now }, how);
  const game = round.games(k)[nth];
  if (game !== undefined) play.put(game, x, y, wide, how);
}

/** Whether the covers of a word would give something away. */
export const secretOf = ({ play: { secrets }, words, guest }: Round, k: number): number => (guest?.k === k ? secrets.of(guest.words) : secrets.ofWord(words[k]!));

/** From far away the planet is a ball that has light from above. */
function lightOf({ turn, down, risen }: { turn: number; down: number; risen: number }): number {
  const d = 1 + down;
  const ball = 0.56 + 0.6 * Math.max(0, Math.cos(turn + 0.5) * d * 0.62 + Math.sqrt(Math.max(0, 1 - d * d)) * 0.78);
  return ball + (0.96 - ball) * risen;
}

/** Under the hand a word already shows its games on the edge of its group. */
function drawPeek(round: Round, { k, nth, lot, land, peek }: Best & { lot: number; land: number; peek: Peek }, { x, y, wide, now }: { x: number; y: number; wide: number; now: number }, look: CoverLook): void {
  const { play } = round;
  const own = round.games(k)[nth]!;
  const t = play.calm ? 1 : clamp((now - peek.since - lot * 14) / 170, 0, 1);
  const of = (word: number) => (word < 0 ? own : (round.games(word)[lot] ?? own));
  const [old, next] = [of(peek.before), of(peek.k)];
  const secret = (word: number) => secretOf(round, word < 0 ? k : word);
  if (t < 1) play.put(old, x, y, wide, { ...look, secret: secret(peek.before) });
  if (t > 0 && (t === 1 || old !== next)) play.put(next, x, y, wide * (0.9 + 0.1 * t), { ...look, secret: secret(peek.k), alpha: (look.alpha ?? 1) * t });
  if (t === 1 && peek.k < 0 && lot === round.blocks[land]!.lots.length - 1) round.peeks.delete(land);
}
