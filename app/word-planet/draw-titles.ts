import { partOf } from "./draw-lots.ts";
import { bigOf } from "./columns.ts";
import { colorOf, namedBelowMoons } from "./draw-words.ts";
import { aroundOf, atSeam, FROM_PLANET, TO_WHEELS } from "./look.ts";
import { SIGNS } from "./paint/letters.ts";
import { clamp, type Point, smooth } from "./play.ts";
import type { Round } from "./round.ts";
import { type Place, LOOK } from "./groups.ts";

/** The names of groups and areas. As the words of a column do, they make room for the die. */
export function drawTitles(round: Round, alpha: number, die: Lies | null): void {
  const { u, v, named, landAt } = round;
  if (u < 0.03 || (u === 1 && v < 0.01)) round.hub = named.seen > 0 ? named.land : landAt[round.center]!;
  if (v < TO_WHEELS.leave[1]) for (const index of round.blocks.keys()) drawTitle(round, index, alpha);
  if (u < FROM_PLANET.fade[1] + 0.1) drawAreas(round, alpha);
  if (v > TO_WHEELS.named[0]) {
    drawWheelNames(round, 1, { alpha: alpha * round.inner, die });
    drawWheelNames(round, 2, { alpha: alpha * round.inner, die });
  }
}

/** Whether a group's name stands in the middle of the whole planet. It goes to its columns when one goes there, and otherwise makes room. */
function hubAt(round: Round, index: number): { isHub: boolean; isAside: boolean } {
  const { hub, u, landAt, eye, n } = round;
  const isAside = index === hub && u < 1 && landAt[clamp(Math.round(round.wrap(eye)), 0, n - 1)] !== index;
  return { isHub: index === hub && u < (isAside ? 0.24 : 1), isAside };
}

/** How large a group's name is, how far below the edge, how much of it is there, and how far it is turned and bent as its place on the edge is. */
interface Title {
  size: number;
  deep: number;
  seen: number;
  tilt: number;
}
/** Above its columns. */
export function aboveColumns(round: Round, index: number): Title {
  const { look: { s, long }, u, v } = round;
  const { land, start, long: wide } = round.blocks[index]!;
  const scale = long / round.span / round.closer;
  const big = bigOf(round);
  const size = round.fit(land.name, wide * scale * round.closer * 0.9, 46 * big * s * clamp(0.5 + scale / s / 1.6, 0, 1)) * namedBelowMoons(round);
  const off = round.offU(round.inColumns(start + wide / 2), round.inColumns(round.along(round.eye)));
  return { size, deep: Math.max(0.6 * size + 8 * s, 42 * big * Math.min(scale, 1.2 * s) * namedBelowMoons(round)), seen: (1 - smooth(0, 0.2, v)) * smooth(7, 10, size) * (u === 1 ? 1 : partOf(u, FROM_PLANET.title, 0.1 * off)), tilt: 1 };
}
/** And on its way there from the middle of the planet. */
function fromMiddle(round: Round, index: number, isAside: boolean): Title {
  const { look: { s, r }, u, v } = round;
  const { size, deep } = aboveColumns(round, index);
  const f = u === 0 ? 0 : smooth(0.03, 0.68, u);
  const first = round.fit(round.blocks[index]!.land.name, r * 0.6, 46 * s);
  const there = isAside ? round.named.seen * (1 - smooth(0.02, 0.22, u)) : round.named.on(smooth(0.05, 0.5, u));
  return { size: first * (Math.max(size, 6) / first) ** f, deep: r + (deep - r) * f, seen: (1 - smooth(0, 0.2, v)) * there, tilt: f };
}

/** A group's name stands above its columns, or in the middle of the whole planet. The wheel that comes up has it again. */
function drawTitle(round: Round, index: number, alpha: number): void {
  const { play, look: { s, r }, u, v, litLand } = round;
  const { land, start, long: wide } = round.blocks[index]!;
  const place = round.inColumns(start + wide / 2);
  const { isHub, isAside } = hubAt(round, index);
  if (u === 0 && !isHub) return;
  const { size, deep, seen, tilt } = isHub ? fromMiddle(round, index, isAside) : aboveColumns(round, index);
  const turn = (v > 0 ? round.fromColumns(place) : round.near(place - round.unit(round.wheel.at)) * round.pitch) / r;
  if (Math.abs(turn) > 1.7 && !isHub) return;
  const spot = round.spotAt(turn, -deep);
  const shown = alpha * seen;
  if (shown < 0.01 || !isNear(round, spot)) return;
  const color = colorOf(land.area);
  const halo = u < 1 ? 0.6 : 0.8 * smooth(0, 0.15, v);
  play.say({ key: `n${land.name}` }, land.name, { x: spot.x, y: spot.y, size }, { turn: spot.turn * tilt, bend: (tilt / Math.max(60, r - deep)) * (isHub ? smooth(0.5, 1, tilt) : 1), color, alpha: shown, blur: round.moved * 0.6, halo });
  play.label({ what: "group", text: land.name, area: land.area, x: spot.x, y: spot.y, half: play.glass.measure(land.name, size) / 2, size, turn: spot.turn * tilt, seen: shown });
  if (index !== litLand || u < 1 || v >= 0.5) return;
  const under = round.spotAt(turn, -(deep + size * 0.72));
  play.glass.shape(under.x, under.y, play.glass.measure(land.name, size) * 0.5, 3 * s, { turn: spot.turn, color, alpha: shown * (1 - 2 * v), foot: 0 });
}

const isNear = ({ play: { wide, deep } }: Round, { x, y }: Point) => x >= -320 && x <= wide + 320 && y >= -60 && y <= deep + 60;

/** Which names of areas stand on their feet in the lower half. It stays so on the way. */
const below = new WeakMap<Round, boolean[]>();

function drawAreas(round: Round, alpha: number): void {
  for (const index of round.areas.keys()) drawArea(round, index, alpha);
}
/** Between two names of areas is so much air at least, in parts of their size. */
const AIR = 0.3;
/** How far a name moves along the edge, in pixels, because it would touch the one beside it. "Bauen" and "Stimmung" need more room than their areas have on a phone. */
function asideOf(round: Round, index: number, { size, high }: { size: number; high: number }): number {
  const { areas, look: { r }, play: { glass } } = round;
  const middleOf = ({ start, long: wide }: (typeof areas)[number]) => (round.inColumns(start) + round.inColumns(start + wide)) / 2;
  const [own, count] = [areas[index]!, areas.length];
  if (count < 3) return 0;
  const [before, after] = [-1, 1].map((step) => {
    const other = areas[(index + step + count) % count]!;
    const far = Math.abs(round.near(middleOf(other) - middleOf(own))) * round.pitch * (1 + high / r);
    return Math.max(0, (glass.measure(LOOK[own.what].name, size) + glass.measure(LOOK[other.what].name, size)) / 2 + AIR * size - far) / 2;
  }) as [number, number];
  return before - after;
}

/** An area's name stands around the planet, and goes over the edge into its ground. */
function drawArea(round: Round, index: number, alpha: number): void {
  const { play, look, u } = round;
  const { s, r, front } = look;
  const { what, start, long: wide } = round.areas[index]!;
  const eye = round.inColumns(round.along(round.eye));
  const [from, to] = [round.inColumns(start), round.inColumns(start + wide)];
  const off = round.offU(clamp(eye, from, to), eye);
  const e = partOf(u, FROM_PLANET.ground, 0.08 * off);
  const seen = alpha * (1 - partOf(u, FROM_PLANET.fade, 0.06 * off));
  if (seen < 0.01) return;
  // Towards the pointer, where its groups come out.
  let middle = (from + to) / 2;
  if (eye > from && eye < to) middle += (clamp(eye, from + (to - from) * 0.12, to - (to - from) * 0.12) - middle) * e * 0.8;
  const around = aroundOf(r, s);
  const size = 38 * around * (1 + 0.35 * e);
  const high = 34 * around;
  const aside = e < 1 ? asideOf(round, index, { size: 38 * around, high }) * (1 - e) : 0;
  const turn = (round.near(middle - round.unit(round.wheel.at)) * round.pitch) / r + aside / (r + high);
  if (Math.abs(turn) > Math.PI) return;
  const sides = below.get(round) ?? [];
  below.set(round, sides);
  if (u < 0.01) sides[index] = Math.cos(turn + front) < 0;
  // In the lower half it stands on its feet, too.
  const isBelow = sides[index] ?? false;
  const at = high + (-118 * around - high) * e;
  const spot = round.spotAt(turn, at);
  const { name } = LOOK[what];
  const how = { turn: isBelow ? spot.turn - Math.PI : spot.turn, alpha: seen * atSeam(look, turn) };
  play.say({ key: `n${what} around` }, name, { x: spot.x, y: spot.y, size }, { ...how, bend: (isBelow ? -1 : 1) / (r + at), color: colorOf(what) });
  play.label({ what: "area", text: name, area: what, x: spot.x, y: spot.y, half: play.glass.measure(name, size) / 2, size, turn: how.turn, seen: how.alpha });
}

/** The die, for whatever lies where it does. */
type Lies = Point & { r: number };
/** How much of a name there is that so much of the die lies on. */
export function besideDie({ x, y }: Point, { half, size }: { half: number; size: number }, die: Lies | null): number {
  if (!die) return 1;
  const far = Math.hypot(Math.max(0, Math.abs(x - die.x) - half), Math.max(0, Math.abs(y - die.y) - size * 0.5));
  return smooth(die.r * 0.8, die.r * 1.15, far);
}

/** A name on one of the two inner wheels: how far along it from the front, in pixels, how large, and half of how wide. */
export function onWheel(round: Round, ring: 1 | 2, index: number): { name: string; area: Place; x: number; size: number; half: number } {
  const { middle } = (ring === 1 ? round.landParts : round.areaParts)[index]!;
  const { size: unit, of } = round.wheel.rings[ring]!;
  const all = round.round(ring);
  const away = (middle - of(round.wheel.at) - round.slip[ring - 1]!) / all;
  const area = ring === 1 ? round.blocks[index]!.land.area : round.areas[index]!.what;
  const [name, size] = [ring === 1 ? round.blocks[index]!.land.name : LOOK[area].name, (ring === 1 ? 23 : 18) * round.look.s];
  return { name, area, x: (away - Math.round(away)) * all * unit, size, half: round.play.glass.measure(name, size) / 2 };
}
/** The names on one of the two inner wheels: groups on the outer one, areas with their signs below it. */
function drawWheelNames(round: Round, ring: 1 | 2, { alpha, die }: { alpha: number; die: Lies | null }): void {
  const { play, look: { s, r }, v } = round;
  const parts = ring === 1 ? round.landParts : round.areaParts;
  const { size: unit } = round.wheel.rings[ring]!;
  const [radius, blur] = [round.radius(ring), round.moves[ring - 1]!];
  const seen = alpha * smooth(...TO_WHEELS.named, v);
  for (const [index, { long }] of parts.entries()) {
    const { name, area, x, size, half } = onWheel(round, ring, index);
    if (Math.abs(x) > play.wide * 0.7) continue;
    const isOver = ring === 1 && round.over === 1 && round.overLand === index;
    const spot = round.spotAt((ring === 1 ? x : x + size * 0.8) / radius, radius - r + (ring === 1 ? 2 * s : 0));
    const look = { color: colorOf(area), alpha: seen * besideDie(spot, { half: ring === 1 ? half : half + size * 0.8, size }, die) * (0.74 + 0.26 * smooth(1, 0, Math.abs(x) / (long * unit)) + (isOver ? 0.14 : 0)), blur };
    play.say({ key: `n${name} on ${ring}` }, name, { x: spot.x, y: spot.y, size }, { ...look, turn: spot.turn, bend: 1 / radius });
    play.label({ what: ring === 1 ? "group" : "area", text: name, area, x: spot.x, y: spot.y, half, size, turn: spot.turn, seen: look.alpha });
    if (ring === 1) continue;
    const sign = round.spotAt((x - half - size * 0.3) / radius, radius - r);
    play.say({ key: `n${area} sign` }, SIGNS[area], { x: sign.x, y: sign.y, size: size * 1.35 }, { ...look, turn: sign.turn });
  }
}
