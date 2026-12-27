import type { Camera, Point } from "./camera.ts";
import { type Ground, regionsAt } from "./ground.ts";
import { clamp } from "./motion.ts";
import type { MapHead } from "../../core/planet/address.ts";
import { COVER_SHAPE } from "../../core/planet/grid.ts";

/** Up to so many hang side by side in front of us. More need a planet of their own. */
const FEW = 40;
/** From so many on, the smaller planet has regions that are worth a name. */
const NAMED = 240;
/** How hard the springs pull, in radians for each second. Each cover has its own pace, so that a flock flies and no block. */
const PACE = 9.5;
const PACES_DIFFER = 2.2;
/** What each cover has in `states`: how much it was found, how far from the middle of the planet it is, and how much it steps back. */
const [ON, OUT, BACK] = [0, 1, 3];

/** The free part of the stage in pixels, from how high the whole planet is seen in it, and which side of it is in front. */
export interface Space {
  wide: number;
  tall: number;
  high: number;
  lat: number;
  lon: number;
  /** So many of the first that were found hang together in the middle of it, also where there are too many for that. */
  front?: number;
}

/**
 * Where every cover is, and where it wants to be. Each one is on a spring, so
 * that all of them can be sent somewhere else at any moment and go on from
 * where they are, as fast as they are.
 */
export class Crowd {
  readonly count: number;
  readonly #home: Float32Array;
  /** Where each one is, and half its height. */
  readonly places: Float32Array;
  readonly states: Float32Array;
  readonly #goals: Float32Array;
  readonly #wants: Float32Array;
  readonly #speeds: Float32Array;
  readonly #outSpeeds: Float32Array;
  readonly #halfSpeeds: Float32Array;
  readonly #paces: Float32Array;
  readonly #moving: Uint8Array;
  /** Of the planet that is there now. The whole one has 1. */
  radius = 1;
  radiusGoal = 1;
  #radiusSpeed = 0;
  /** The best first, or null while nobody looks for anything. */
  found: readonly number[] | null = null;
  /** Where the few that were found hang. */
  middle: { lat: number; lon: number } | null = null;
  /** Nobody has left the ground of the whole planet. */
  isHome = true;
  isStill = true;
  /** Something has changed that the graphics card has to know. */
  isNew = true;

  constructor({ places, games }: Ground) {
    this.count = games.ids.length;
    this.#home = places;
    this.places = places.slice();
    this.#goals = places.slice();
    this.states = new Float32Array(this.count * 4);
    this.#wants = new Float32Array(this.count * 4);
    this.#speeds = new Float32Array(this.count * 3);
    this.#outSpeeds = new Float32Array(this.count);
    this.#halfSpeeds = new Float32Array(this.count);
    this.#moving = new Uint8Array(this.count);
    this.#paces = Float32Array.from({ length: this.count }, (_, index) => PACE + ((Math.sin(index * 12.9898) * 43758.5453) % 1) * PACES_DIFFER);
    for (let at = OUT; at < this.count * 4; at += 4) this.states[at] = this.#wants[at] = 1;
  }

  pointOf(index: number): Point {
    return at(this.places, index);
  }
  /** The numbers of all games. */
  get all(): Iterable<number> {
    return Array(this.count).keys();
  }
  halfOf(index: number): number {
    return this.places[index * 4 + 3]!;
  }
  outOf(index: number): number {
    return this.states[index * 4 + OUT]!;
  }
  /** Where it will be, for whoever flies there now. */
  goalOf(index: number): { point: Point; half: number; out: number } {
    return { point: at(this.#goals, index), half: this.#goals[index * 4 + 3]!, out: this.#wants[index * 4 + OUT]! };
  }

  /** Sends everybody to where they belong now. `isAtOnce` is for whoever wants no motion. */
  send(found: readonly number[] | null, camera: Camera, space: Space, isAtOnce: boolean): void {
    this.found = found;
    this.middle = null;
    this.radiusGoal = 1;
    this.#goals.set(this.#home);
    for (let at = 0; at < this.count * 4; at += 4) {
      this.#wants[at + ON] = 0;
      this.#wants[at + OUT] = 1;
      this.#wants[at + BACK] = found ? 1 : 0;
    }
    // Nothing that was found hangs here: the planet stays as it is, and goes dark.
    if (found && found.length > 0) this.#gather(found, camera, space);
    this.#moving.fill(1);
    this.isStill = false;
    if (isAtOnce) this.#jump();
  }

  /** What was found becomes a planet of its own, and everything else goes. */
  #gather(found: readonly number[], camera: Camera, space: Space): void {
    const { wide, tall, high } = space;
    // The largest one that can be seen as a whole, and a little less with few.
    const most = Math.min(wide * 0.46, tall * 0.455);
    const focal = camera.scaleAt(camera.view.high);
    const radius = Math.min(1, ((1 + high) * most) / Math.hypot(focal, most)) * (0.66 + 0.34 * Math.min(1, Math.sqrt(found.length / 2500)));
    this.radiusGoal = radius;
    for (let index = 0; index < this.count; index += 1) {
      this.#wants[index * 4 + OUT] = radius * 0.86;
      this.#goals[index * 4 + 3] = 0;
    }
    if (found.length <= FEW) this.#hang(found, camera, radius, space);
    else this.#wrap(found, radius, space);
  }

  #place(index: number, lat: number, lon: number, half: number, out: number): void {
    this.#goals.set([Math.cos(lat) * Math.sin(lon), Math.sin(lat), Math.cos(lat) * Math.cos(lon), half], index * 4);
    this.#wants.set([1, out, 0, 0], index * 4);
  }

  /** Around the smaller planet, ring by ring from its top. Whoever was a neighbour stays one, but for those in front. */
  #wrap(all: readonly number[], radius: number, { lat: look, lon, front = 0 }: Space): void {
    const home = this.#home;
    const rings = ringsFor(all.length);
    const half = (Math.PI / rings.length / 2) * radius * 0.95;
    const share = all.length / roomIn(rings);
    let [from, sum] = [0, 0];
    const rows = rings.map(({ lat, room }, ring) => {
      sum += room * share;
      const to = ring === rings.length - 1 ? all.length : Math.round(sum);
      const count = to - from;
      from = to;
      return Array.from({ length: count }, (_, place) => ({ lat, lon: lon + ((place + 0.5 + (ring % 2) * 0.25 - count / 2) * 2 * Math.PI) / count }));
    });
    const taken = new Set(front > 0 ? closest(rows.flat(), { lat: clamp(look, -0.4, 0.4), lon }, front) : []);
    for (const [turn, spot] of [...taken].entries()) this.#place(all[turn]!, spot.lat, spot.lon, half, radius);
    const found = taken.size > 0 ? all.slice(taken.size) : all;
    const byLat = found.toSorted((a, b) => home[b * 4 + 1]! - home[a * 4 + 1]!);
    // Where most of them are is in the middle of what one sees, and the seam behind.
    const [x, z] = found.reduce(([sx, sz], index) => [sx + home[index * 4]!, sz + home[index * 4 + 2]!], [0, 0]);
    const middle = Math.atan2(x, z);
    const lons = new Float64Array(this.count);
    for (const index of found) lons[index] = turned(Math.atan2(home[index * 4]!, home[index * 4 + 2]!) - middle);
    let next = 0;
    for (const row of rows) {
      const free = taken.size > 0 ? row.filter((spot) => !taken.has(spot)) : row;
      const own = byLat.slice(next, (next += free.length)).toSorted((a, b) => lons[a]! - lons[b]!);
      for (const [place, index] of own.entries()) this.#place(index, free[place]!.lat, free[place]!.lon, half, radius);
    }
  }

  /** Too few to look for them all over a planet: they hang in front of us, the best in the middle. */
  #hang(found: readonly number[], camera: Camera, radius: number, { wide, tall, high, lat, lon }: Space): void {
    const count = found.length;
    const out = radius * 1.01;
    const scale = (camera.scaleAt(camera.view.high) / (1 + high - out)) * out;
    const columns = Math.min(count, Math.max(1, Math.round(Math.sqrt(count * (wide < tall ? 0.9 : 1.9)))));
    const rows = Math.ceil(count / columns);
    const cell = Math.min(0.78 / radius ** 0.5, 1.28 / rows, 1.6 / (columns * COVER_SHAPE), (wide * 0.86) / (columns * COVER_SHAPE * 1.04 * scale), (tall * 0.84) / (rows * scale));
    const middle = { lat: clamp(lat, -0.4, 0.4), lon };
    const spots = found.map((_, place) => {
      const row = Math.floor(place / columns);
      const inRow = row === rows - 1 ? count - row * columns : columns;
      const up = middle.lat + ((rows - 1) / 2 - row) * cell;
      return { lat: up, lon: middle.lon + (((place % columns) - (inRow - 1) / 2) * cell * COVER_SHAPE * 1.04) / Math.cos(up) };
    });
    const away = (spot: { lat: number; lon: number }) => Math.hypot(spot.lat - middle.lat, spot.lon - middle.lon);
    spots.sort((a, b) => away(a) - away(b));
    for (const [turn, index] of found.entries()) this.#place(index, spots[turn]!.lat, spots[turn]!.lon, (cell / 2) * out * 0.92, out);
    this.middle = middle;
  }

  /** The names of the regions, where those of their games that were found hang now. */
  regions(ground: Ground): MapHead["regions"] {
    const { found } = this;
    if (!found || found.length < NAMED) return [];
    const sums = new Map<number, [x: number, y: number, z: number, games: number]>();
    for (const index of found) {
      const region = regionsAt(ground)[index]!;
      const sum = sums.get(region) ?? [0, 0, 0, 0];
      for (let k = 0; k < 3; k += 1) sum[k]! += this.#goals[index * 4 + k]!;
      sum[3] += 1;
      sums.set(region, sum);
    }
    return [...sums].filter(([, [, , , games]]) => games > found.length / 60).toSorted((a, b) => b[1][3] - a[1][3]).map(([region, [x, y, z]]) => {
      const { name } = ground.head.regions[region]!;
      return { name, level: 0, lat: Math.atan2(y, Math.hypot(x, z)), lon: Math.atan2(x, z) };
    });
  }

  #jump(): void {
    this.places.set(this.#goals);
    this.states.set(this.#wants);
    [this.radius, this.#radiusSpeed] = [this.radiusGoal, 0];
    for (const speeds of [this.#speeds, this.#outSpeeds, this.#halfSpeeds]) speeds.fill(0);
  }

  /** One step of all springs. True while something moves. */
  step(since: number): boolean {
    if (this.isStill) return false;
    // After a long frame they go on where they were, and don't leap.
    const dt = Math.min(0.034, since / 1000);
    const soon = 1 - Math.exp(-dt / 0.055);
    let moves = false;
    for (let index = 0; index < this.count; index += 1) {
      if (this.#moving[index] === 0) continue;
      if (this.#stepOne(index, dt, soon)) moves = true;
      else this.#moving[index] = 0;
    }
    const by = this.radiusGoal - this.radius;
    this.#radiusSpeed = (this.#radiusSpeed + by * 100 * dt) / (1 + 20 * dt);
    this.radius += this.#radiusSpeed * dt;
    if (Math.abs(by) < 0.0008 && Math.abs(this.#radiusSpeed) < 0.002) [this.radius, this.#radiusSpeed] = [this.radiusGoal, 0];
    else moves = true;
    this.isHome = this.radius > 0.99 && !moves && (this.found === null || this.found.length === 0);
    this.isStill = !moves;
    this.isNew = true;
    return true;
  }

  /** A spring that never swings back, worked out half implicitly, which stays calm with long frames. */
  #stepOne(index: number, dt: number, soon: number): boolean {
    const [places, states, goals, wants, speeds] = [this.places, this.states, this.#goals, this.#wants, this.#speeds];
    const [at, v, pace] = [index * 4, index * 3, this.#paces[index]!];
    const slower = 1 / (1 + 2 * pace * dt);
    let left = 0;
    const [x, y, z] = [places[at]!, places[at + 1]!, places[at + 2]!];
    const [gx, gy, gz] = [goals[at]!, goals[at + 1]!, goals[at + 2]!];
    const near = x * gx + y * gy + z * gz;
    let [vx, vy, vz] = [speeds[v]!, speeds[v + 1]!, speeds[v + 2]!];
    if (near < 0.9999999 || Math.abs(vx) + Math.abs(vy) + Math.abs(vz) > 1e-5) {
      // Along the ground, the short way.
      const angle = Math.acos(clamp(near, -1, 1));
      const [tx, ty, tz] = [gx - x * near, gy - y * near, gz - z * near];
      const pull = (pace * pace * angle) / (Math.hypot(tx, ty, tz) || 1);
      vx = (vx + tx * pull * dt) * slower;
      vy = (vy + ty * pull * dt) * slower;
      vz = (vz + tz * pull * dt) * slower;
      const [nx, ny, nz] = [x + vx * dt, y + vy * dt, z + vz * dt];
      const size = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
      left = angle + Math.abs(vx) + Math.abs(vy) + Math.abs(vz);
      if (left < 0.0004) [places[at], places[at + 1], places[at + 2], vx, vy, vz] = [gx, gy, gz, 0, 0, 0];
      else [places[at], places[at + 1], places[at + 2]] = [nx * size, ny * size, nz * size];
      [speeds[v], speeds[v + 1], speeds[v + 2]] = [vx, vy, vz];
    }
    const outBy = wants[at + OUT]! - states[at + OUT]!;
    const halfBy = goals[at + 3]! - places[at + 3]!;
    this.#outSpeeds[index] = (this.#outSpeeds[index]! + outBy * pace * pace * dt) * slower;
    this.#halfSpeeds[index] = (this.#halfSpeeds[index]! + halfBy * pace * pace * dt) * slower;
    states[at + OUT]! += this.#outSpeeds[index]! * dt;
    places[at + 3]! += this.#halfSpeeds[index]! * dt;
    const [onBy, backBy] = [wants[at + ON]! - states[at + ON]!, wants[at + BACK]! - states[at + BACK]!];
    states[at + ON]! += onBy * soon;
    states[at + BACK]! += backBy * soon;
    left += Math.abs(outBy) + Math.abs(halfBy) * 20 + Math.abs(onBy) + Math.abs(backBy);
    if (left >= 0.004) return true;
    for (let k = 0; k < 4; k += 1) states[at + k] = wants[at + k]!;
    places[at + 3] = goals[at + 3]!;
    this.#outSpeeds[index] = this.#halfSpeeds[index] = 0;
    return false;
  }
}

const at = (points: Float32Array, index: number): Point => [points[index * 4]!, points[index * 4 + 1]!, points[index * 4 + 2]!];
const turned = (lon: number): number => Math.atan2(Math.sin(lon), Math.cos(lon));

interface Spot {
  lat: number;
  lon: number;
}
/** So many that are the closest to a place, and the closest first. */
function closest(spots: Spot[], { lat, lon }: Spot, count: number): Spot[] {
  const by = Float64Array.from(spots, (spot) => Math.sin(spot.lat) * Math.sin(lat) + Math.cos(spot.lat) * Math.cos(lat) * Math.cos(spot.lon - lon));
  const least = by.toSorted().at(-count) ?? -1;
  return spots.flatMap((spot, k) => (by[k]! < least ? [] : { spot, by: by[k]! })).toSorted((a, b) => b.by - a.by).slice(0, count).map(({ spot }) => spot);
}

interface Ring {
  lat: number;
  /** So many covers fit side by side. */
  room: number;
}
const roomIn = (rings: Ring[]): number => rings.reduce((sum, { room }) => sum + room, 0);

/** The fewest rings around a planet that have room for so many covers. */
function ringsFor(covers: number): Ring[] {
  for (let count = 3; ; count += 1) {
    const tall = Math.PI / count;
    const rings = Array.from({ length: count }, (_, ring): Ring => {
      const lat = Math.PI / 2 - (ring + 0.5) * tall;
      return { lat, room: Math.max(1, Math.floor((2 * Math.PI * Math.cos(lat)) / (tall * COVER_SHAPE))) };
    });
    if (roomIn(rings) >= covers) return rings;
  }
}
