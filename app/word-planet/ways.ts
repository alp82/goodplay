import { LILAC } from "./arrows.ts";
import { aboveColumns, onWheel } from "./draw-titles.ts";
import { colorOf } from "./draw-words.ts";
import { OPEN, WALL, WHEELS } from "./groups.ts";
import type { Kind } from "./hints.ts";
import type { Path } from "./light.ts";
import type { Orb } from "./moons/moon.ts";
import type { Color } from "./paint/looks.ts";
import type { Parts } from "./parts.ts";
import { clamp, type Point } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";

/** An arrow of a hint. One that points up is turned. */
interface Sign extends Point {
  turn: number;
  way: 1 | -1;
  half: number;
}
/** What a hand could do, and what shows it: light on the edge of what it could turn, and an arrow at each end of what stands there. Whatever lights up by itself asks `hints.of`. */
interface Way {
  kind: Kind;
  edge?: Path;
  arrows?: Sign[];
}
/** A part of something round, as angles: around `front`, and so far to both sides. */
interface Arc extends Point {
  r: number;
  front: number;
  far: number;
}
/** How bright the light on an edge is, how far it reaches to each side, and how thick its middle is. */
const [BRIGHT, WIDE, CORE] = [0.6, 46, 1.5];
/** Half of an arrow, at least and at most, in pixels. */
const [SMALL, LARGE] = [13, 35];
/** One that is smaller than that says nothing, and light alone has to do. */
const LEAST = 7;
/** Air between a name and the middle of its arrow. */
const BESIDE = 48;
const UP = -Math.PI / 2;

const onArc = ({ x, y, r, front, far }: Arc, t: number): Point & { turn: number } => {
  const turn = front + t * far;
  return { x: x + Math.sin(turn) * r, y: y - Math.cos(turn) * r, turn };
};
/** Light from one end of it to the other. */
const along = (arc: Arc): Path => (t, out) => {
  const { x, y } = onArc(arc, 2 * t - 1);
  [out.x, out.y] = [x, y];
};
const atEnds = (arc: Arc, half: number): Sign[] => ([-1, 1] as const).map((way) => ({ ...onArc(arc, way), way, half }));
/** One points up and one down, on both sides of a place. */
const upAndDown = (x: number, top: number, foot: number, half: number): Sign[] => [{ x, y: top, turn: UP, way: 1, half }, { x, y: foot, turn: UP, way: -1, half }];

/** Where somebody is, for what comes there once and what comes again. */
export const placeKey = ({ approach: { zoom }, sky: { opened, moons } }: Parts): string => [zoom.to, opened.is, ...moons.here.map(({ word, with: others }) => `${word.at}+${others.size}`)].join();

/** What a hand could do right now where somebody is, what matters most first. */
export function waysOf(parts: Parts): Way[] {
  const { side, sky: { opened }, approach: { zoom }, spin: { die } } = parts;
  const isAtWall = opened.isIn || zoom.to === WALL;
  const own = isAtWall ? ofWall(parts) : side ? onPhone(side, zoom.to) : onPlanet(parts);
  return [...ofMoons(parts), ...own, ...(die.alpha > 0.9 ? [{ kind: "throw" as const }] : [])];
}

/** All of it turns, and before that a sign says how one comes nearer (nearer.ts). Its light goes around, and the arrows lie where nothing else is: around the middle, or on a phone in the sky above it. */
function onWhole({ look: { x, y, r, s } }: Round, isPhone: boolean): Way[] {
  const small = Math.min(1, r / 330);
  const arrows = isPhone ? atEnds({ x, y, r: r + 64 * s, front: 0, far: 0.4 }, 15 * s) : atEnds({ x, y, r: r * 0.3, front: 0, far: 1.05 }, 26 * Math.min(s, small));
  return [{ kind: "nearer" }, { kind: "words", edge: along({ x, y, r, front: 0, far: 2.3 }), arrows }];
}
function onPlanet({ round, play: { wide }, approach: { zoom } }: Parts): Way[] {
  if (zoom.to === 0) return onWhole(round, false);
  const { x, y, r, s, lands, areas } = round.look;
  const half = clamp(26 * s, SMALL, LARGE);
  const words: Way = { kind: "words", edge: along({ x, y, r, front: 0, far: (wide * 0.4) / r }), arrows: atEnds(nameOf(round, zoom.to >= WHEELS), half) };
  if (zoom.to < WHEELS) return [words];
  const inner = (ring: 1 | 2): Way => ({ kind: ring === 1 ? "lands" : "areas", edge: along({ x, y, r: r - (ring === 1 ? lands : areas)[0], front: 0, far: (wide * 0.38) / r }), arrows: inPart(round, ring, half) });
  return [words, inner(1), inner(2)];
}
/** On an inner wheel they stand in the part that is at the top, as large as it has room for them beside its name. */
function inPart(round: Round, ring: 1 | 2, most: number): Sign[] {
  const { x, y } = round.look;
  const index = round.partAt(ring, 0);
  const part = onWheel(round, ring, index);
  const wide = (ring === 1 ? round.landParts : round.areaParts)[index]!.long * round.wheel.rings[ring]!.size;
  // An area has its sign before its name.
  const named = part.half + (ring === 1 ? 0 : 0.9 * part.size);
  const half = Math.min(most, (wide / 2 - named) * 0.4);
  const r = round.radius(ring);
  return half < LEAST ? [] : atEnds({ x, y, r, front: part.x / r, far: (wide / 2 + named) / 2 / r }, half);
}
/** Around the word at the top, or around the name of the group before its columns. */
function nameOf(round: Round, isWord: boolean): Arc {
  const { look: { x, y, r, s, word }, play: { glass } } = round;
  const k = round.landAt[round.center]!;
  const { land, start, long } = round.blocks[k]!;
  const { size, deep } = isWord ? { size: round.wordSpot(round.center).size, deep: word.deep } : aboveColumns(round, k);
  const front = isWord ? 0 : (round.near(round.inColumns(start + long / 2) - round.unit(round.wheel.at)) * round.pitch) / r;
  const half = glass.measure(isWord ? round.words[round.center]!.text : land.name, size) / 2;
  return { x, y, r: r - deep, front, far: (half + BESIDE * s) / (r - deep) };
}
/** A thumb turns the wheel, or runs along the marks at the edge of the window. */
function onPhone(side: Side, at: number): Way[] {
  const { look: { x, y, r, front }, scale: s, middleY, marks, frame: { wide, many } } = side;
  // Beside its edge, between the covers and what stands at the right.
  const arc = { x, y, r, front, far: (250 * s) / r };
  const aside: Way = { kind: "words", edge: along(arc), arrows: atEnds({ ...arc, r: r + 11 * s }, 15 * s) };
  if (at >= OPEN) return [aside];
  const [top, foot] = [marks.yOf(0), marks.yOf(many - 1)];
  // The edge of the fan is outside of the window. Its blades leave a lane free there.
  const fan: Way = { kind: "words", arrows: upAndDown(318 * s, middleY - 150 * s, middleY + 150 * s, 15 * s) };
  const turns = at === 0 ? onWhole(side, true) : [at < WHEELS ? fan : aside];
  return [...turns, { kind: "marks", arrows: upAndDown(wide - 25 * s, top + 8 * s, foot - 8 * s, 15 * s) }];
}
/** The edge below a wall. A computer has arrows there anyway, which light up (arrows.ts). A thumb rolls the wall up and down, and between the word and the die there is room to say so. */
function ofWall({ play: { wide }, round: { look: { x, y, r, s } }, side, walls, sky: { opened }, spin: { die } }: Parts): Way[] {
  if ((opened.is ? opened.wall : walls.center).loop.isStill) return [];
  const [from, to] = [0, wide].map((at) => Math.asin(clamp((at - x) / r, -1, 1))) as [number, number];
  const edge = along({ x, y, r, front: (from + to) / 2, far: (to - from) / 2 });
  return [{ kind: "wall", edge, ...(side && { arrows: upAndDown(die.x - die.r - 20 * s, die.y - 17 * s, die.y + 17 * s, SMALL * s) }) }];
}

/** Two that could become one, and those that are one. Their own light is that of their edge. */
function ofMoons({ round: { look: { s } }, sky: { moons, opened }, approach: { zoom } }: Parts): Way[] {
  const { here, merge } = moons;
  if (opened.hasHand || zoom.to > OPEN || here.some(({ up }) => up < 0.99)) return [];
  const group = merge.groups[0]?.list.map(({ own }) => own);
  const two = (group ?? here).slice(-2);
  const [a, b] = two.map(({ seen }) => seen).toSorted((one, other) => one.x - other.x);
  if (!a || !b || (!group && !moons.wall(two).count)) return [];
  const half = 0.8 * clamp(26 * s, SMALL, LARGE);
  return [group ? { kind: "part", arrows: outwards(b, half) } : { kind: "join", arrows: between([a, b], half) }];
}
/** To the left of them the sign of the group stands, and on a phone their names. */
const outwards = ({ x, y, r }: Orb, half: number): Sign[] => [{ x: x + r * 1.15 + 1.25 * half, y, turn: 0, way: 1, half }];
const between = ([a, b]: [Orb, Orb], most: number): Sign[] => {
  const half = Math.min(most, Math.max(0, b.x - b.r - a.x - a.r) / 5.5);
  return ([-1, 1] as const).map((way) => ({ x: (a.x + a.r + b.x - b.r) / 2 - way * 1.25 * half, y: (a.y + b.y) / 2, turn: 0, way, half }));
};

/** The hint that is there, above everything else. It finds its place anew in each picture, so it is right in a window that changes, too. */
export function drawHint(parts: Parts): void {
  const { play: { hints, arrow }, round, spin: { light }, sky } = parts;
  const { part, speaks } = hints;
  if (part < 0.01) return;
  const { edge, arrows = [] } = waysOf(parts).find(({ kind }) => kind === speaks) ?? {};
  const [r, g, b] = colorOf((sky.opened.list.at(-1)?.word ?? round.words[round.center]!).area);
  const color: Color = [r * 0.6 + 0.4, g * 0.6 + 0.4, b * 0.6 + 0.4];
  const { s } = round.look;
  if (edge) light.line(edge, 0, 1, { color, alpha: BRIGHT * part, wide: WIDE * s, core: CORE * Math.max(1, s), isEven: true, shade: 0.15 });
  light.put();
  for (const one of arrows) arrow.put({ ...one, thick: Math.max(1.1, one.half / 22), tint: LILAC, alpha: 0.9 * part, glow: 0.4 });
}
