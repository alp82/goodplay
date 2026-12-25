import type { Sight } from "../../moments.ts";
import { clamp } from "../../play.ts";
import type { Moving } from "../moving.ts";
import { type Cast, footOf, LIGHT, type Stand, WIDE } from "./cast.ts";
import type { Melted } from "./melt.ts";
import { Melting } from "./melting.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How tall a sign is with its light, usually and at most, in its own pixels. */
const [TALL, HIGH] = [62, 82];
/** Where the page's head ends for a sign. */
const HEAD = 66;
/** Between two of these a pixel of a sign is as large as so much of the window's scale. */
const [CELL, LEAST, MOST] = [3.6, 1, 5];
/** Faster than so many pixels a second there is only one sign, which goes over from group to group, until the wheel is slower than the other number. */
const [QUICK, SLOW] = [640, 260];
/** So does it when so many groups come within so many milliseconds, and the wheel is faster than this. */
const [MANY, WITHIN, FAST] = [2, 480, 300];
/** How far to both sides the covers count for the place of a sign, in parts of the window: while the wheel is quick, and at rest. */
const [ALL, MIDDLE] = [0.5, 0.16];
/** Slower than this the wheel rests. */
const RESTS = 40;

/**
 * The group in the middle has a sign in the free sky above its covers.
 * The wheel pushes it: turned slowly the old one goes and the new one comes. Turned quickly there is only one, which melts from the sign of each group into that of the next (`melting.ts`), and becomes the one of the group where the wheel stops.
 */
export class SkySign {
  readonly #cast: Cast;
  readonly #melt: { now: Melted | null };
  readonly #melting = new Melting();
  #group = "";
  #now = 0;
  /** When the last few groups came to the middle. */
  readonly #changes = Array.from({ length: MANY }, () => -9999);
  /** Which way the wheel goes: 1 is to the right. */
  #way = 1;
  /** Covers have pushed one away. The next one comes when the wheel rests. */
  #waits = false;

  constructor(cast: Cast, melt: { now: Melted | null }) {
    [this.#cast, this.#melt] = [cast, melt];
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
    const isResting = Math.abs(runs) < RESTS * sight.scale;
    if (isResting) this.#waits = false;
    if (!mayStand) this.#leaves(goes > 0 ? 0.07 * sight.scale : 0);
    else if (sight.calm) this.#still(sight, isResting);
    else if (!this.#isOne(sight, runs / sight.scale)) {
      this.#settle(sight);
      if (this.#cast.own && this.#isPushed(sight)) this.#makesWay();
    }
    this.#melts(sight, runs / sight.scale);
  }
  /** On the way in the covers come up behind it. */
  #leaves(lift: number): void {
    this.#cast.leaves({ haste: 3, lift });
    this.#melting.goes(lift);
    this.#waits = false;
  }
  #makesWay(): void {
    this.#cast.leaves({ haste: 2 });
    this.#waits = true;
  }
  /** Without movement it is there or it isn't. */
  #still(sight: Sight, isResting: boolean): void {
    const [name, { own }] = [sheetOf(sight.group), this.#cast];
    if (isResting && own?.name === name && !this.#isPushed(sight)) return;
    this.#cast.clear();
    this.#melting.isOn = false;
    const stand = isResting && name ? standFor(sight, name, MIDDLE) : null;
    if (stand && name) this.#cast.own = this.#cast.enters(name, stand, "stay");
  }

  /** Whether there is only the one that melts. It begins as what stands there, and at the end what stands there goes on from it. */
  #isOne(sight: Sight, runs: number): boolean {
    const [cast, melting, name] = [this.#cast, this.#melting, sheetOf(sight.group)];
    const isFast = Math.abs(runs) > QUICK || (this.#now - this.#changes.at(-1)! < WITHIN && Math.abs(runs) > FAST);
    if (!melting.isOn) {
      if (!isFast) return false;
      const shown = cast.takes();
      const stand = shown ?? (name && cast.has(name) ? standFor(sight, name, ALL) : null);
      const from = shown?.name ?? name;
      if (from && stand) melting.begins(from, { x: stand.x, y: shown ? stand.y : footOf(from, stand), cell: stand.cell }, shown);
      for (const actor of cast.all) actor.haste = 3;
      return true;
    }
    if (isFast || Math.abs(runs) > SLOW) return true;
    // One that didn't come yet can't be there at the end.
    if (!name || !cast.has(name)) melting.goes();
    else if (melting.rested === name) {
      const { x, y, cell } = melting.picture;
      cast.own = cast.enters(name, { x, y, cell }, "stay");
      melting.isOn = false;
    }
    return true;
  }
  #melts(sight: Sight, runs: number): void {
    const [melting, name] = [this.#melting, sheetOf(sight.group)];
    if (!melting.isOn) return void (this.#melt.now = null);
    const [next, across] = [name && this.#cast.has(name) ? name : null, Math.abs(runs) > SLOW ? ALL : MIDDLE];
    const seen = next ?? melting.picture.to.name;
    const stand = standFor(sight, seen, across) ?? standFor(sight, seen, MIDDLE);
    melting.tick(sight.since, { name: next, at: stand && { x: stand.x, y: footOf(seen, stand), cell: stand.cell }, runs });
    const picture = melting.picture;
    this.#melt.now = melting.isOn ? { ...picture, x: picture.x + this.#cast.push } : null;
  }
  /** The one of the group in the middle comes, unless it is there. */
  #settle(sight: Sight): void {
    const [cast, way, name] = [this.#cast, this.#way, sheetOf(sight.group)];
    const { scale, z, group } = sight;
    const { own } = cast;
    if (own && own.name === name) {
      // On the last piece of the way out the covers still sink, and it stands on them.
      if (z - Math.round(z) > 0.01) own.stand = standFor(sight, name, MIDDLE) ?? own.stand;
      return;
    }
    cast.leaves({ speed: way * 1050 * scale });
    if (!name || this.#waits || group === "") return;
    const stand = standFor(sight, name, MIDDLE);
    if (stand) cast.own = cast.enters(name, stand, "come", own ? -way * 250 * scale : 0);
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
