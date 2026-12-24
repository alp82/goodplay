import { partOf } from "./draw-lots.ts";
import { colorOf } from "./draw-words.ts";
import { FROM_PLANET, TO_WHEELS } from "./look.ts";
import { SIGNS } from "./paint/letters.ts";
import { clamp, smooth } from "./play.ts";
import type { Round } from "./round.ts";
import { LOOK } from "./groups.ts";

/** The names of groups and areas. */
export function drawTitles(round: Round, alpha: number): void {
  const { u, v, overLand, landAt } = round;
  if (u < 0.03 || (u === 1 && v < 0.01)) round.hub = overLand >= 0 ? overLand : landAt[round.center]!;
  if (v < TO_WHEELS.leave[1]) for (const index of round.blocks.keys()) drawTitle(round, index, alpha);
  if (u < FROM_PLANET.fade[1] + 0.1) drawAreas(round, alpha);
  if (v > TO_WHEELS.named[0]) {
    drawWheelNames(round, 1, alpha);
    drawWheelNames(round, 2, alpha);
  }
}

/** A group's name stands above its columns, or in the middle of the whole planet. The wheel that comes up has it again. */
function drawTitle(round: Round, index: number, alpha: number): void {
  const { play, look: { s, r, long }, u, v } = round;
  const { land, start, long: wide } = round.blocks[index]!;
  const place = round.inColumns(start + wide / 2);
  // It goes to its columns when one goes there, and otherwise makes room.
  const isAside = index === round.hub && u < 1 && round.landAt[clamp(Math.round(round.wrap(round.eye)), 0, round.n - 1)] !== index;
  const isHub = index === round.hub && u < (isAside ? 0.24 : 1);
  if (u === 0 && !isHub) return;
  const eye = round.inColumns(round.along(round.eye));
  const scale = long / round.span;
  const big = 1 + 0.8 * (round.high - 1);
  let size = round.fit(land.name, wide * scale * 0.9, 46 * big * s * clamp(0.5 + scale / s / 1.6, 0, 1));
  let deep = Math.max(0.6 * size + 8 * s, 42 * big * Math.min(scale, 1.2 * s));
  let [seen, tilt] = [1 - smooth(0, 0.2, v), 1];
  if (isHub) {
    const f = u === 0 ? 0 : smooth(0.03, 0.68, u);
    const first = round.fit(land.name, r * 0.6, 46 * s);
    [size, deep, tilt] = [first * (Math.max(size, 6) / first) ** f, r + (deep - r) * f, f];
    if (isAside) seen *= 1 - smooth(0.02, 0.22, u);
  } else seen *= smooth(7, 10, size) * (u === 1 ? 1 : partOf(u, FROM_PLANET.title, 0.1 * round.offU(place, eye)));
  if (round.litLand >= 0 && u === 1 && index !== round.litLand) seen *= 1 - 0.45 * (1 - v);
  const turn = (v > 0 ? round.fromColumns(place) : round.near(place - round.unit(round.wheel.at)) * round.pitch) / r;
  if (Math.abs(turn) > 1.7 && !isHub) return;
  const spot = round.spotAt(turn, -deep);
  const shown = alpha * seen;
  if (shown < 0.01 || spot.x < -320 || spot.x > play.wide + 320 || spot.y > play.deep + 60 || spot.y < -60) return;
  const color = colorOf(land.area);
  const halo = u < 1 ? 0.6 : 0.8 * smooth(0, 0.15, v);
  play.glass.say(land.name, spot.x, spot.y, size, { turn: spot.turn * tilt, bend: (tilt / Math.max(60, r - deep)) * (isHub ? smooth(0.5, 1, tilt) : 1), color, alpha: shown, blur: round.moved * 0.6, halo });
  play.label({ what: "group", text: land.name, area: land.area, x: spot.x, y: spot.y, half: play.glass.measure(land.name, size) / 2, size, turn: spot.turn * tilt, seen: shown });
  if (index !== round.litLand || u < 1 || v >= 0.5) return;
  const under = round.spotAt(turn, -(deep + size * 0.72));
  play.glass.shape(under.x, under.y, play.glass.measure(land.name, size) * 0.5, 3 * s, { turn: spot.turn, color, alpha: shown * (1 - 2 * v), foot: 0 });
}

/** Which names of areas stand on their feet in the lower half. It stays so on the way. */
const below = new WeakMap<Round, boolean[]>();

export function drawAreas(round: Round, alpha: number): void {
  for (const index of round.areas.keys()) drawArea(round, index, alpha);
}
/** An area's name stands around the planet, and goes over the edge into its ground. */
function drawArea(round: Round, index: number, alpha: number): void {
  const { play, look: { s, r, long, front }, u, litArea, outer: big } = round;
  const { what, start, long: wide } = round.areas[index]!;
  const eye = round.inColumns(round.along(round.eye));
  const [from, to] = [round.inColumns(start), round.inColumns(start + wide)];
  const off = round.offU(clamp(eye, from, to), eye);
  const e = partOf(u, FROM_PLANET.ground, 0.08 * off);
  const seen = alpha * (1 - partOf(u, FROM_PLANET.fade, 0.06 * off)) * (litArea >= 0 && litArea !== index ? 1 - 0.6 * (1 - u) : 1);
  if (seen < 0.01) return;
  // Towards the pointer, where its groups come out.
  let middle = (from + to) / 2;
  if (eye > from && eye < to) middle += (clamp(eye, from + (to - from) * 0.12, to - (to - from) * 0.12) - middle) * e * 0.8;
  const turn = (round.near(middle - round.unit(round.wheel.at)) * round.pitch) / r;
  if (Math.abs(turn) > Math.PI) return;
  const size = 38 * big * s * (1 + 0.35 * e);
  const high = 34 * big * s;
  const sides = below.get(round) ?? below.set(round, []).get(round)!;
  if (u < 0.01) sides[index] = Math.cos(turn + front) < 0;
  // In the lower half it stands on its feet, too.
  const isBelow = sides[index] ?? false;
  const at = high + (-118 * big * s - high) * e;
  const spot = round.spotAt(turn, at);
  const isOpen = long > 2 * Math.PI * r * 1.001;
  const { name } = LOOK[what];
  const how = { turn: isBelow ? spot.turn - Math.PI : spot.turn, alpha: seen * (isOpen ? smooth(Math.PI, 2.9, Math.abs(turn)) : 1) };
  play.glass.say(name, spot.x, spot.y, size, { ...how, bend: (isBelow ? -1 : 1) / (r + at), color: colorOf(what) });
  play.label({ what: "area", text: name, area: what, x: spot.x, y: spot.y, half: play.glass.measure(name, size) / 2, size, turn: how.turn, seen: how.alpha });
}

/** The names on one of the two inner wheels: groups on the outer one, areas with their signs below it. */
function drawWheelNames(round: Round, ring: 1 | 2, alpha: number): void {
  const { play, look: { s, r }, v } = round;
  const parts = ring === 1 ? round.landParts : round.areaParts;
  const { size: unit, of } = round.wheel.rings[ring]!;
  const [all, here, radius] = [round.round(ring), of(round.wheel.at) + round.slip[ring - 1]!, round.radius(ring)];
  const [blur, size] = [round.moves[ring - 1]!, (ring === 1 ? 23 : 18) * s];
  const seen = alpha * smooth(...TO_WHEELS.named, v);
  for (const [index, { middle, long }] of parts.entries()) {
    const away = (middle - here) / all;
    const x = (away - Math.round(away)) * all * unit;
    if (Math.abs(x) > play.wide * 0.7) continue;
    const area = ring === 1 ? round.blocks[index]!.land.area : round.areas[index]!.what;
    const name = ring === 1 ? round.blocks[index]!.land.name : LOOK[area].name;
    const isOver = ring === 1 && round.over === 1 && round.overLand === index;
    const look = { color: colorOf(area), alpha: seen * (0.74 + 0.26 * smooth(1, 0, Math.abs(x) / (long * unit)) + (isOver ? 0.14 : 0)), blur };
    const spot = round.spotAt((ring === 1 ? x : x + size * 0.8) / radius, radius - r + (ring === 1 ? 2 * s : 0));
    play.glass.say(name, spot.x, spot.y, size, { ...look, turn: spot.turn, bend: 1 / radius });
    play.label({ what: ring === 1 ? "group" : "area", text: name, area, x: spot.x, y: spot.y, half: play.glass.measure(name, size) / 2, size, turn: spot.turn, seen: look.alpha });
    if (ring === 1) continue;
    const sign = round.spotAt((x - play.glass.measure(name, size) / 2 - size * 0.3) / radius, radius - r);
    play.glass.say(SIGNS[area], sign.x, sign.y, size * 1.35, { ...look, turn: sign.turn });
  }
}
