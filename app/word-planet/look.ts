import { COLUMNS, OPEN, WALL, WHEELS } from "./groups.ts";
import { clamp, type Point, smooth } from "./play.ts";
import type { Places } from "./places.ts";
import type { Round } from "./round.ts";

/** Where the planet stands and how large everything on it is, seen from one height: 0 the whole planet, 3 the columns of words, 5 the wheels of one group, 6 an open tower, 8 its wall. */
export interface Look {
  z: number;
  /** Its middle, and how large it is. */
  x: number;
  y: number;
  r: number;
  /** The side that one stands before, as an angle from its top. */
  front: number;
  /** The whole round, in pixels along the edge. */
  long: number;
  /** 0 while words stand in columns, 1 when each has its own place on the edge. */
  row: number;
  /** How large the window is, against the one that all of this was drawn for. */
  s: number;
  word: { deep: number; size: number };
  lands: [from: number, to: number];
  areas: [from: number, to: number];
}
/** The heights at which it rests. */
export const STOPS = [0, COLUMNS, WHEELS, OPEN, WALL];

type Part = readonly [from: number, to: number];
/** When each kind of thing goes, from 0 to 1. From the planet to its columns first the ground, then the titles, then words and covers … */
export const FROM_PLANET: Record<"ground" | "fade" | "rise" | "title" | "unfold", Part> = { ground: [0, 0.4], fade: [0.3, 0.58], rise: [0.06, 0.62], title: [0.38, 0.64], unfold: [0.52, 0.72] };
/** … and from there to the wheels one after the other, so that no word goes through the name of another ring: what isn't needed there goes, the words go up into their lanes, the wheels come up from below, and the towers grow. */
export const TO_WHEELS: Record<"grow" | "word" | "leave" | "climb" | "rings" | "named" | "first" | "rest", Part> = { grow: [0.14, 0.72], word: [0.04, 0.52], leave: [0.04, 0.3], climb: [0.16, 0.54], rings: [0.4, 0.86], named: [0.56, 0.8], first: [0.26, 0.62], rest: [0.42, 0.84] };
/** So far below their place the wheels begin, where no window shows them. */
const BELOW = 560;
/** Where the edge stands when a tower is open, and before the wall, in parts of the window. */
export const [OPEN_AT, OPEN_AT_LOW] = [0.628, 0.82];
const [WALL_AT, WALL_AT_LOW] = [0.832, 0.84];

/** A round that has its edge there. */
export const seat = (edge: Point, r: number, front = 0) => ({ x: edge.x - Math.sin(front) * r, y: edge.y + Math.cos(front) * r, r, front });

/** Between two looks at the same planet: its edge goes straight, and its size evenly. */
export function between(a: Look, b: Look, t: number): Look {
  if (t <= 0) return a;
  const edge = ({ x, y, r, front }: Look) => ({ x: x + Math.sin(front) * r, y: y - Math.cos(front) * r });
  const [from, to, by] = [edge(a), edge(b), Math.min(1, t)];
  const middle = { x: from.x + (to.x - from.x) * by, y: from.y + (to.y - from.y) * by };
  return { ...a, ...seat(middle, a.r * (b.r / a.r) ** by, a.front + (b.front - a.front) * by) };
}

/** How large the whole planet is, and where its top stands. */
export function orbit({ play: { wide, tall, isPhone }, isLow }: Places, crown = 0): { r: number; top: number } {
  const head = isPhone ? 118 : isLow ? 100 : 86;
  const r = isPhone ? Math.min(wide * 0.4, (tall - head) * 0.36) : Math.min((tall - head) * 0.405, wide * 0.28);
  const own = r * (1 - 0.2 * crown);
  return { r: own, top: head + (tall - head) * ((isPhone ? 0.46 : 0.515) + 0.045 * crown) - own };
}

export function lookAt(round: Round, z: number): Look {
  const { n, crown, isLow, play: { wide, tall } } = round;
  const s = round.scale;
  const whole = orbit(round, crown);
  // The way between two resting places is one single movement. At the last two the word's own ring is the only horizon.
  const way = (...steps: number[]) => through(steps, z);
  const open = 146 * s * n;
  const r = Math.exp(way(...[whole.r, 1850 * s, 2350 * s, 2500 * s, 6200 * s].map(Math.log)));
  const long = Math.exp(way(...[2 * Math.PI * whole.r, round.span * s * round.wideColumns, n * 128 * s, open, open * 1.2].map(Math.log)));
  const tops = isLow ? [0.5, 0.61, OPEN_AT_LOW, WALL_AT_LOW] : [0.29, 0.55, OPEN_AT, WALL_AT];
  const y = way(whole.top, ...tops.map((part) => part * tall));
  const near = { deep: 56, size: 84, lands: [146, 208], areas: [212, 272] };
  // The wheels come up from below, and go down again before the wall.
  const rises = z > COLUMNS && z < WHEELS ? (1 - smooth(...TO_WHEELS.rings, (z - COLUMNS) / 2)) * BELOW * s : 0;
  const sinks = smooth(OPEN, 7.6, z) * Math.max(0, tall * (1.07 - WALL_AT) - near.lands[0]! * s - rises);
  const lane = (deep: number) => deep * s + rises + sinks;
  return {
    z, ...seat({ x: wide / 2, y }, r), s,
    // While it opens its arms, a round never becomes shorter than the planet is.
    long: Math.max(long, 2 * Math.PI * r), row: smooth(...TO_WHEELS.word, clamp((z - COLUMNS) / 2, 0, 1)),
    word: { deep: near.deep * s * clamp((z - 1.5) / 5.5, 0.5, 1), size: near.size * s },
    lands: [lane(near.lands[0]!), lane(near.lands[1]!)], areas: [lane(near.areas[0]!), lane(near.areas[1]!)],
  };
}

/** A smooth way through the resting places. What moves between them already begins and ends softly, so it doesn't slow down at either end. */
export function through(steps: number[], z: number, places = STOPS): number {
  let k = 0;
  while (k < places.length - 2 && z >= places[k + 1]!) k += 1;
  const long = places[k + 1]! - places[k]!;
  const t = (z - places[k]!) / long;
  const secant = (i: number) => (steps[i + 1]! - steps[i]!) / (places[i + 1]! - places[i]!);
  const slope = (i: number) => {
    if (i === 0) return secant(0);
    if (i === steps.length - 1) return secant(i - 1);
    const [l, r] = [secant(i - 1), secant(i)];
    return l * r <= 0 ? 0 : (2 * l * r) / (l + r);
  };
  const [m, o] = [slope(k) * long, slope(k + 1) * long];
  const [t2, t3] = [t * t, t * t * t];
  return (2 * t3 - 3 * t2 + 1) * steps[k]! + (t3 - 2 * t2 + t) * m + (3 * t2 - 2 * t3) * steps[k + 1]! + (t3 - t2) * o;
}
