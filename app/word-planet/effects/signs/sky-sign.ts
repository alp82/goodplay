import type { Sight } from "../../moments.ts";
import { clamp } from "../../play.ts";
import type { Moving } from "../moving.ts";
import { type Cast, LIGHT, type Stand, WIDE } from "./cast.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How tall a sign is with its light, usually and at most, in its own pixels. */
const [TALL, HIGH] = [62, 82];
/** Where the page's head ends for a sign. */
const HEAD = 66;
/** Between two of these a pixel of a sign is as large as so much of the window's scale. */
const [CELL, LEAST, MOST] = [3.6, 1, 5];
/** So many groups within so many milliseconds, and faster than so many pixels a second, and they rush past. */
const [MANY, WITHIN, FAST] = [2, 480, 200];
/** Slower than this the wheel rests. */
const RESTS = 40;
/** Milliseconds between two that rush past, and for how long after them the next one comes in like that. */
const [NEXT, AFTER] = [135, 260];

/**
 * The group in the middle has a sign in the free sky above its covers.
 * The wheel pushes it: turned slowly the old one goes and the new one comes, and turned quickly one after the other rushes past, until the last one brakes, goes too far and settles.
 */
export class SkySign {
  readonly #cast: Cast;
  #stand: Stand | null = null;
  #group = "";
  #now = 0;
  /** When the last few groups came to the middle. */
  readonly #changes = Array.from({ length: MANY }, () => -9999);
  #spins = false;
  #rushed = { at: -9999, name: "" };
  /** Which way the wheel goes: 1 is to the right. */
  #way = 1;
  /** Covers have pushed one away. The next one comes when the wheel rests. */
  #waits = false;

  constructor(cast: Cast) {
    this.#cast = cast;
  }

  tick(sight: Sight, moving: Moving): void {
    const { runs, goes, mayStand } = moving;
    this.#now += sight.since;
    if (Math.abs(runs) > 20) this.#way = Math.sign(runs);
    if (sight.group !== this.#group) {
      this.#group = sight.group;
      this.#changes.unshift(this.#now);
      this.#changes.pop();
    }
    if (!mayStand) return this.#leaves(goes > 0 ? 0.07 * sight.scale : 0);
    const isResting = Math.abs(runs) < RESTS * sight.scale;
    if (isResting) this.#waits = false;
    if (sight.calm) return this.#still(sight, isResting);
    const wasSpinning = this.#spins;
    this.#spins = this.#now - this.#changes.at(-1)! < WITHIN && Math.abs(runs) > FAST * sight.scale;
    if (this.#spins) return this.#rush(sight);
    this.#settle(sight, wasSpinning);
    if (this.#cast.own?.way === "stands" && this.#isPushed(sight)) this.#makesWay();
  }
  /** On the way in the covers come up behind it. */
  #leaves(lift: number): void {
    this.#cast.leaves({ haste: 3, lift });
    [this.#stand, this.#spins, this.#waits] = [null, false, false];
  }
  #makesWay(): void {
    this.#cast.leaves({ haste: 2 });
    [this.#stand, this.#waits] = [null, true];
  }
  /** Without movement it is there or it isn't. */
  #still(sight: Sight, isResting: boolean): void {
    const [name, { own }] = [sheetOf(sight.group), this.#cast];
    if (isResting && own?.name === name && !this.#isPushed(sight)) return;
    this.#cast.clear();
    const stand = isResting && name ? standFor(sight, name, 0.16) : null;
    if (stand && name) this.#cast.own = this.#cast.enters(name, stand, "stay");
  }

  /** One after the other goes past. */
  #rush(sight: Sight): void {
    const { wide, group } = sight;
    const [cast, way, name] = [this.#cast, this.#way, sheetOf(group)];
    cast.leaves({ way: "rushes", speed: way * wide * 1.5 });
    if (!name || name === this.#rushed.name || this.#now - this.#rushed.at < NEXT) return;
    const stand = (this.#stand = standFor(sight, name, 0.5) ?? this.#stand);
    if (stand && cast.enters(name, stand, "fast", { x: -way * (wide / 2 + (WIDE / 2) * stand.cell), speed: way * wide * 1.75, way: "rushes" })) this.#rushed = { at: this.#now, name };
  }
  /** The one of the group in the middle comes, unless it is there. */
  #settle(sight: Sight, wasSpinning: boolean): void {
    const [cast, way, name] = [this.#cast, this.#way, sheetOf(sight.group)];
    const { wide, scale, z, group } = sight;
    const { own } = cast;
    const isRushed = wasSpinning || own?.way === "brakes" || this.#now - this.#rushed.at < AFTER;
    if (own && own.name === name) {
      // On the last piece of the way out the covers still sink, and it stands on them.
      if (z - Math.round(z) > 0.01) own.stand = standFor(sight, name, 0.16) ?? own.stand;
      return;
    }
    cast.leaves(isRushed ? { way: "rushes", speed: way * wide * 1.5 } : { speed: way * 1050 * scale });
    if (!name || this.#waits || group === "") return;
    const stand = isRushed && this.#stand ? this.#stand : standFor(sight, name, 0.16);
    if (!stand) return;
    this.#stand = stand;
    if (!isRushed) {
      cast.own = cast.enters(name, stand, "come", { from: own ? -way * 250 * scale : 0 });
      return;
    }
    // The one that rushes there already is the one that brakes, also when it is past the middle.
    const rushing = cast.all.find((actor) => actor.way === "rushes" && actor.name === name && actor.x * way < wide * 0.36);
    if (rushing) rushing.way = "brakes";
    cast.own = rushing ?? cast.enters(name, stand, "fast", { x: -way * wide * 0.62, speed: way * wide * 1.75, way: "brakes" });
  }

  /** Whether a moon or a cover needs the room. */
  #isPushed({ moons, covers }: Sight): boolean {
    const stand = this.#cast.own?.stand;
    if (!stand) return false;
    const [half, tall] = [WIDE * 0.42 * stand.cell, TALL * 0.42 * stand.cell];
    if (moons.some((moon) => Math.abs(moon.x - stand.x) < moon.r + half && Math.abs(moon.y - stand.y) < moon.r + tall)) return true;
    return covers.some(({ x, y, w }) => Math.abs(x - stand.x) < w / 2 + half && y - w / 1.5 < stand.y + tall * 0.8);
  }
}

/** Where there is room for that sign over the covers, or null. `across` is how far to both sides the covers count, in parts of the window. */
export function standFor({ wide, tall, scale, covers, moons, ground, glass: { ratio } }: Sight, name: string, across: number): Stand | null {
  let top = tall;
  for (const { x, y, w } of covers) if (Math.abs(x - wide / 2) < wide * across) top = Math.min(top, y - w * 0.7);
  if (top === tall) return null;
  const room = top - HEAD;
  let cell = Math.floor(Math.min(clamp(CELL * scale, 2, MOST), room / HIGH) * ratio) / ratio;
  // In a low window only one that is low itself has room.
  if (cell < LEAST) {
    if (room < (SHEETS[name]!.h - 2 * LIGHT) * LEAST) return null;
    cell = LEAST;
  }
  const y = top - (TALL / 2 + 3) * cell - Math.max(0, room - (TALL + 14) * cell) * 0.24;
  // Beside the middle when a moon is there.
  for (const aside of [0, -0.23, 0.23]) {
    const x = wide * (0.5 + aside);
    const down = (x - wide / 2) ** 2 / (2 * ground.r);
    const isFree = !moons.some((moon) => Math.abs(moon.x - x) < moon.r + WIDE * 0.5 * cell && Math.abs(moon.y - y - down) < moon.r + TALL * 0.5 * cell);
    if (isFree) return { x, y: y + down, cell, from: HEAD, to: top + down };
  }
  return null;
}
