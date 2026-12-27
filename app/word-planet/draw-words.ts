import { bigOf, TOP } from "./columns.ts";
import { partOf } from "./draw-lots.ts";
import { BY_DIE } from "./headroom.ts";
import { FROM_PLANET, TO_WHEELS } from "./look.ts";
import type { Color } from "./paint/looks.ts";
import type { Spot } from "./places.ts";
import { clamp, mix, type Play, type Point, smooth } from "./play.ts";
import type { Round } from "./round.ts";
import type { Word } from "./words.ts";
import { LOOK, type Place, PLACES } from "./groups.ts";

/** Where a word lies, for whoever points at it: how far around it is, how deep below the edge, and half of how wide and high it is. */
export interface Told {
  k: number;
  turn: number;
  deep: number;
  half: number;
  high: number;
}
/** Where a word stands now, how large it is, and how much of it is there. Written into one thing that is used again for each. */
export interface WordPlace {
  turn: number;
  deep: number;
  size: number;
  seen: number;
  /** How large it would be in its column. */
  own: number;
}
export const WHITE: Color = [1, 1, 1];
const colors = new Map<Place, Color>(PLACES.map((place) => {
  const number = Number.parseInt(LOOK[place].color.slice(1), 16);
  return [place, [((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255]];
}));
export const colorOf = (place: Place): Color => colors.get(place) ?? WHITE;

/** Smaller letters than this can't be read in a column. */
const LEAST = 8.4;

/** So far the line on the planet's lower edge keeps the words of a column away, in pixels. */
const BY_LINE = 14;
/** Columns come together so much at most, and where the planet makes room for its moons. The words that still find none there are the least known. */
const [TIGHTEST, TIGHTEST_MOONS] = [0.78, 0.75];
/** So much of that their words get smaller, and with moons, where more of it goes from the room between them. */
const [SHRINKS, SHRINKS_MOONS] = [0.5, 0.3];
/** Below moons the first words keep so much of their distance from the name of their group, which gets smaller there as well. */
const KEEPS = 0.4;

/** How long columns are where they stand, against how they were laid out. */
function tightness({ look: { y, r, s }, play: { tall }, headroom, crown }: Round, scale: number): number {
  return clamp((tall - BY_DIE * s - (y - r)) / (headroom.column * scale), mix(TIGHTEST, TIGHTEST_MOONS, crown), 1);
}
/** How large the name of a group is below moons, against what it is without them. */
export function namedBelowMoons(round: Round): number {
  return 1 - 0.5 * round.crown * (1 - tightness(round, columnScale(round).scale));
}
/** How much of a word of a column there is above the line and beside the die. */
function above({ look: { s }, play: { wide, tall, over }, v }: Round, { x, y, turn }: Spot, { half, size }: { half: number; size: number }): number {
  if (v === 1) return 1;
  const [across, low] = [Math.abs(Math.cos(turn)) * half, y + Math.abs(Math.sin(turn)) * half + size * 0.5];
  const byDie = smooth(across + 60 * s, across + 38 * s, Math.abs(x - wide / 2));
  const edge = tall - over - (BY_LINE + (BY_DIE - BY_LINE) * byDie) * s;
  return 1 - (1 - v) * smooth(edge - size * 0.4, edge, low);
}

/** How much larger the words of a column are than they were laid out, and how much lower they stand to leave room for the name of their group, which shrinks less. */
function columnScale({ look: { long, s }, span, closer }: Round): { scale: number; lower: number } {
  const scale = Math.min(long / span / closer, 1.18 * s);
  return { scale, lower: Math.max(0, 58 * s - 82 * scale) };
}

/** Finds out where a word stands. `eye` is the place that one looks at, among the columns. */
export function placeWord(round: Round, own: number, eye: number): WordPlace {
  const { look: { r, long }, n, u, v, place: out } = round;
  if (v === 1) {
    out.turn = round.turnOf(own);
    [out.deep, out.size] = laneOf(round, own, round.tower.opened === 0 ? 0 : round.tower.openAt(round.awayOf(own)));
    [out.seen, out.own] = [1, out.size];
    return out;
  }
  const { scale, lower } = columnScale(round);
  const cell = round.cells[own]!;
  const tight = tightness(round, scale);
  const smaller = scale * (1 - (1 - tight) * mix(SHRINKS, SHRINKS_MOONS, round.crown));
  const kept = round.crown * KEEPS * (1 - tight) * TOP * bigOf(round);
  const size = cell.size * smaller;
  [out.deep, out.size, out.seen, out.own] = [(cell.deep * tight + kept) * scale + lower, size, 1, size];
  // Words of a column begin below each other, whatever size they have.
  const half = (cell.wide * smaller * r * round.span) / ((r - out.deep) * long);
  const middle = round.inColumns(cell.middle - cell.half + half);
  if (v > 0) toWheels(round, own, middle);
  else out.turn = (round.near(middle - round.unit(round.wheel.at)) * (long / n)) / r;
  if (u < 1) {
    // They unfold out of their title, one line after the other.
    const f = partOf(u, FROM_PLANET.unfold, 0.22 * Math.min(1, cell.deep / 650) + 0.05 * round.offU(middle, eye));
    out.deep -= (1 - f) * 34 * scale;
    out.size *= 0.85 + 0.15 * f;
    out.seen = smooth(0.15, 0.9, f);
  }
  return out;
}

/** First along the edge, while each is still in a line of its own, and then up. So they don't run into each other. */
function toWheels(round: Round, own: number, middle: number): void {
  const { look: { r, s }, play, v, place: out } = round;
  const off = round.offV(own);
  const from = round.fromColumns(middle);
  out.turn = (from + (round.onWheels(own) - from) * partOf(v, TO_WHEELS.word, 0.06 * off)) / r;
  const lift = partOf(v, TO_WHEELS.climb, 0.14 * off);
  const [deep, size] = laneOf(round, own, 0);
  out.deep += (deep - out.deep) * lift;
  out.size = Math.exp(Math.log(out.size) * (1 - lift) + Math.log(size) * lift);
  // Those still far below are quieter for a moment, and those that won't be in sight on the wheels go first.
  out.seen *= 1 - 0.4 * smooth(0, 0.3, v) * (1 - lift);
  const p = 128 * s;
  if (Math.abs(round.eyeAt + round.near(own - round.eye) * p) > play.wide / 2 + p * 0.8) out.seen *= 1 - smooth(0, 0.3, v) * (1 - smooth(0.8, 1, v));
}

/** Its place on the wheels: one of three lanes, or the first one above an open tower. */
function laneOf(round: Round, own: number, g: number): [deep: number, size: number] {
  const { look, n } = round;
  const { text } = round.words[own]!;
  // Three lanes, also where the round closes.
  const lane = own === n - 1 && n % 3 === 1 ? 1 : own % 3;
  const [deep, size] = [look.word.deep + (lane * 38 - 10) * look.s, round.fit(text, 2.2 * round.pitch, 27 * look.s)];
  if (g === 0) return [deep, size];
  const large = round.fit(text, round.openRoom, 50 * look.s);
  return [deep + (look.word.deep + 6 * look.s - deep) * g, size + (large - size) * g];
}

/** Where a word stands now, and how large it is. */
export function wordSpot(round: Round, k: number): Spot & { size: number } {
  const { turn, deep, size } = placeWord(round, round.wrap(k), round.inColumns(round.along(round.eye)));
  return { ...round.spotAt(turn, -deep), size: Math.max(8, size) };
}

const swells = new WeakMap<Round, Map<number, number>>();
/** How much larger a word is because a pointer lies on it. */
function swelling(round: Round, own: number, slow: number): number {
  const swell = swells.get(round) ?? new Map<number, number>();
  swells.set(round, swell);
  const before = swell.get(own) ?? 0;
  const next = before + ((round.hover === own || (round.litWord === own && round.v > 0) ? 1 : 0) - before) * slow;
  if (next > 0.01) swell.set(own, next);
  else swell.delete(own);
  return next;
}

/** The words, each on its arc. */
export function drawWords(round: Round, since: number, alpha: number): void {
  const { n, u, v } = round;
  round.told.length = 0;
  if (u <= FROM_PLANET.unfold[0]) return;
  const isOnWay = v > 0 && v < 1;
  const reach = round.reach(round.pitch * 0.5 + 200) + 1 + (isOnWay ? 6 : 0);
  let [from, to] = [Math.ceil(round.wheel.at - reach), Math.floor(round.wheel.at + reach)];
  if (v < 1) {
    // A column holds words from all over its group, so all of a group is there.
    from -= round.wrap(from) - round.blocks[round.landAt[round.wrap(from)]!]!.land.from;
    to += round.blocks[round.landAt[round.wrap(to)]!]!.land.to - 1 - round.wrap(to);
  }
  const count = Math.min(n, to - from + 1);
  const crowd = new Crowd(round);
  const first = Math.round(round.short(round.eye));
  const way = { eye: round.inColumns(round.along(round.eye)), slow: 1 - Math.exp(-since / 80), alpha, crowd: isOnWay ? crowd : null };
  for (let j = 0; j < (isOnWay ? 2 * count : count); j += 1) {
    // On the way from the one that is meant outwards, so that the others make room for it.
    const k = isOnWay ? first + (j % 2 === 0 ? j / 2 : -(j + 1) / 2) : from + j;
    if (k >= from && k < from + count) drawWord(round, round.wordAt(k), way);
  }
}

function drawWord(round: Round, own: number, { eye, slow, alpha, crowd }: { eye: number; slow: number; alpha: number; crowd: Crowd | null }): void {
  const { play, look: { r, s }, v } = round;
  const { turn, deep, size, seen, own: inColumn } = placeWord(round, own, eye);
  const isLit = round.isLit(own);
  if ((v === 0 && inColumn < LEAST && !isLit) || seen < 0.02 || Math.abs(turn) > 1.62) return;
  if (round.guest?.k === own) return void sayTogether(play, round.guest.words, { ...round.look, r: r - deep, size, turn, alpha: alpha * seen, blur: round.moved });
  const spot = round.spotAt(turn, -deep);
  const g = swelling(round, own, slow);
  const big = size * (1 + 0.09 * g + (isLit ? 0.1 : 0));
  if (!isInSight(play, spot, big, s)) return;
  const word = round.words[own]!;
  const half = play.glass.measure(word.text, big) / 2;
  const there = seen * above(round, spot, { half, size: big });
  if (there < 0.02) return;
  // On the way they cross each other and both wheels. Whoever is closer to the pointer goes in front.
  const free = crowd ? crowd.yields(turn * (r - deep), deep, { half, size: big, seen: there }) : 1;
  const shown = there * free * (v === 0 ? smooth(LEAST, 9.4, inColumn) : 1) * Math.max(loudness(round, own), g, isLit ? 1 : 0);
  const color = colorOf(word.area);
  const tint = isLit ? color : g > 0.02 && round.look.row < 0.5 ? mixed(color, g) : WHITE;
  play.say({ key: `n${word.at}`, word: word.at }, word.text, { x: spot.x, y: spot.y, size: big }, { turn: spot.turn, bend: 1 / (r - deep), alpha: alpha * shown, color: tint, blur: round.moved });
  play.label({ what: "word", text: word.text, area: word.area, x: spot.x, y: spot.y, half, size: big, turn: spot.turn, seen: alpha * shown });
  if (size >= 9 && there > 0.6) round.told.push({ k: own, turn, deep, half, high: big * 0.5 });
}

/** Words side by side on an arc, as large as they fit. Gives how far they reach to each side, and how large they are. */
export function sayTogether({ glass, wide }: Play, words: Word[], { x, y, r, size, turn = 0, alpha, blur = 0, room = wide * 0.8 }: Point & { r: number; size: number; turn?: number; alpha: number; blur?: number; room?: number }): { half: number; size: number } {
  const gap = size * 0.62;
  const long = words.reduce((sum, { text }) => sum + glass.measure(text, size), 0) + gap * (words.length - 1);
  const by = Math.min(1, room / long);
  let at = -(long * by) / 2;
  for (const { text, area } of words) {
    const w = glass.measure(text, size * by);
    const own = turn + (at + w / 2) / r;
    glass.say(text, x + Math.sin(own) * r, y - Math.cos(own) * r, size * by, { turn: own, bend: 1 / r, alpha, halo: 0, blur, color: colorOf(area) });
    at += w + gap * by;
  }
  return { half: (long * by) / 2, size: size * by };
}

const isInSight = ({ wide, deep }: Play, { x, y }: Spot, size: number, s: number) => y <= deep + size && y >= -size && x >= -260 * s && x <= wide + 260 * s;
const mixed = (color: Color, much: number): Color => [1 + (color[0] - 1) * much, 1 + (color[1] - 1) * much, 1 + (color[2] - 1) * much];

/** Well known words are louder in their columns, and on the wheels the one in the middle is. */
function loudness(round: Round, own: number): number {
  const { look: { row }, cells } = round;
  const far = Math.abs(round.awayOf(own));
  const inColumn = 0.62 + 0.3 * clamp((cells[own]!.size - 16) / 12, 0, 1);
  return inColumn * (1 - row) + (0.68 + 0.32 * smooth(0.6, 0.2, far)) * row;
}

/** The words on their way, from the closest one outwards: where each is, and how much of it is there. */
export class Crowd {
  readonly #round: Round;
  readonly #words: { along: number; deep: number; half: number; size: number; seen: number }[] = [];
  constructor(round: Round) {
    this.#round = round;
  }
  /** How much of a word is left beside those that go in front of it, and before both wheels. */
  yields(along: number, deep: number, { half, size, seen }: { half: number; size: number; seen: number }): number {
    const { look, v } = this.#round;
    let free = 1;
    for (const other of this.#words) {
      const across = half + other.half - Math.abs(along - other.along);
      if (across <= 0) continue;
      const down = (size + other.size) * 0.42 - Math.abs(deep - other.deep);
      if (down > 0) free = Math.min(free, 1 - 0.9 * smooth(0, 16, across) * smooth(0, 9, down) * other.seen);
    }
    this.#words.push({ along, deep, half, size, seen: Math.min(1, seen * free * 1.4) });
    const on = smooth(look.lands[0] - 16 * look.s, look.lands[0] + 6 * look.s, deep) * smooth(look.areas[1] + 22 * look.s, look.areas[1], deep);
    return free * (1 - 0.72 * on * smooth(0.14, 0.4, v));
  }
}
