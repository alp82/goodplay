import type { Sight } from "../../moments.ts";
import { clamp } from "../../play.ts";
import { headOf, leastCell, SIGN } from "../../sizes.ts";
import type { Moving } from "../moving.ts";
import { type Actor, type Cast, footOf, LIGHT, type Stand, WIDE } from "./cast.ts";
import type { Melted } from "./melt.ts";
import { Melting } from "./melting.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How tall a sign is with its light, usually and at most, in its own pixels. */
const [TALL, HIGH] = [62, 82];
/** Where the page's head ends for how large a sign is. Where it really ends no sign goes. */
const HEAD = 66;
/** Between two of these a pixel of a sign is as large as so much of the window's scale. */
const [CELL, MOST] = [3.6, 5];
/** Faster than so many pixels a second there is only one sign, which goes over from group to group, until the wheel is slower than the other number. */
const [QUICK, SLOW] = [640, 260];
/** So does it when so many groups come within so many milliseconds, and the wheel is faster than this. */
const [MANY, WITHIN, FAST] = [2, 480, 300];
/** How far to both sides the covers count for the place of a sign, in parts of the window: while the wheel is quick, and at rest. */
const [ALL, MIDDLE] = [0.5, 0.16];
/** Slower than this the wheel rests. */
const RESTS = 40;
/** How quickly it makes way for a cover, in milliseconds. */
const MAKES_WAY = 90;

/**
 * The group in the middle has a sign in the free sky above its covers.
 * As long as that group stays its sign plays on, whatever moves: a cover that needs the room pushes it up, and where it finds none nobody sees it for a while.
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
  /** Where covers have pushed it. When the wheel rests it looks for its place anew. */
  #aim: Stand | null = null;

  constructor(cast: Cast, melt: { now: Melted | null }) {
    [this.#cast, this.#melt] = [cast, melt];
  }

  tick(sight: Sight, moving: Moving): void {
    const { runs, goes, mayStand } = moving;
    this.#now += sight.since;
    if (Math.abs(runs) > 20) this.#way = Math.sign(runs);
    if (sight.group !== this.#group) {
      this.#group = sight.group;
      this.#aim = null;
      this.#changes.unshift(this.#now);
      this.#changes.pop();
    }
    const isResting = Math.abs(runs) < RESTS * sight.scale;
    if (sight.calm) this.#still(sight, mayStand && isResting);
    else if (!mayStand) this.#leaves(sight, goes > 0 ? 0.07 * sight.scale : 0);
    else if (!this.#isOne(sight, runs / sight.scale)) this.#settle(sight, Math.abs(runs) > SLOW * sight.scale, isResting);
    this.#melts(sight, runs / sight.scale);
  }
  /** On the way in the covers come up behind it. */
  #leaves(sight: Sight, lift: number): void {
    if (this.#cast.own?.name === sheetOf(sight.group)) this.#cast.hides(lift);
    else this.#cast.leaves({ haste: 3 });
    this.#melting.goes(lift);
    this.#aim = null;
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
      // Within one group its sign plays on, however quick the wheel is.
      const isMelting = isFast && cast.own?.name !== name;
      if (isMelting) this.#begins(sight, name);
      return isMelting;
    }
    if (isFast || Math.abs(runs) > SLOW) return true;
    // One that didn't come yet can't be there at the end.
    if (!name || !cast.has(name)) melting.goes();
    else if (melting.rested === name) {
      const { x, y, cell, to } = melting.picture;
      cast.resumes(name, { x, y, cell }, to.step);
      melting.isOn = false;
    }
    return true;
  }
  #begins(sight: Sight, name: string | undefined): void {
    const cast = this.#cast;
    const shown = cast.takes();
    const stand = shown ?? (name && cast.has(name) ? standFor(sight, name, ALL) : null);
    const from = shown?.name ?? name;
    if (from && stand) this.#melting.begins(from, { x: stand.x, y: shown ? stand.y : footOf(from, stand), cell: stand.cell }, shown);
    for (const actor of cast.all) actor.haste = 3;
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
  #settle(sight: Sight, isQuick: boolean, isResting: boolean): void {
    const [cast, way, name] = [this.#cast, this.#way, sheetOf(sight.group)];
    const { scale, group } = sight;
    const { own } = cast;
    if (own && own.name === name) return this.#stays(sight, own, { isQuick, isResting });
    cast.leaves({ speed: way * 1050 * scale });
    if (!name || group === "") return;
    const stand = standFor(sight, name, MIDDLE);
    if (stand) cast.own = cast.enters(name, stand, "come", own ? -way * 250 * scale : 0);
  }

  /** Its group is still the one in the middle. */
  #stays(sight: Sight, own: Actor, { isQuick, isResting }: { isQuick: boolean; isResting: boolean }): void {
    const [cast, { name, stand, isShown }] = [this.#cast, own];
    if (!isShown) {
      const next = standFor(sight, name, MIDDLE);
      const isSame = next && Math.hypot(next.x - stand.x, next.y - stand.y) < stand.cell;
      if (next && (isSame || cast.isHidden)) cast.shows(next);
      return;
    }
    // On the last piece of the way out the covers still sink, and it stands on them.
    if (sight.z - Math.round(sight.z) > 0.01) {
      own.stand = standFor(sight, name, MIDDLE) ?? stand;
      return;
    }
    const isPushed = this.#isPushed(sight);
    if (isPushed || (this.#aim && isResting)) this.#aim = standFor(sight, name, isQuick ? ALL : MIDDLE);
    // Beside a moon there is another place, and it doesn't walk across to that.
    if (isPushed && (!this.#aim || Math.abs(this.#aim.x - stand.x) > stand.cell)) cast.hides();
    else if (this.#aim) own.stand = between(stand, this.#aim, 1 - Math.exp(-sight.since / MAKES_WAY));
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

/** A part of the way from where it stands to there. */
function between(from: Stand, to: Stand, part: number): Stand {
  const goes = (a: number, b: number) => a + (b - a) * part;
  return { x: goes(from.x, to.x), y: goes(from.y, to.y), cell: goes(from.cell, to.cell), ...(to.from !== undefined && to.to !== undefined && { from: to.from, to: to.to }) };
}

/** Where there is room for that sign over the covers, or null. `across` is how far to both sides the covers count, in parts of the window. */
export function standFor({ wide, tall, scale, covers, moons, ground, glass: { ratio } }: Sight, name: string, across: number): Stand | null {
  let top = tall;
  for (const { x, y, w } of covers) if (Math.abs(x - wide / 2) < wide * across) top = Math.min(top, y - w * 0.7);
  if (top === tall) return null;
  const [room, head, least] = [top - HEAD, headOf(wide), leastCell(ratio)];
  let cell = Math.floor(Math.min(clamp(CELL * scale, 2, MOST), room / HIGH, (top - head) / SIGN) * ratio) / ratio;
  // In a low window only one that is low itself has room.
  if (cell <= least) {
    cell = least;
    if (top - head < (SHEETS[name]!.h - 2 * LIGHT) * cell) return null;
  }
  const y = top - (TALL / 2 + 3) * cell - Math.max(0, room - (TALL + 14) * cell) * 0.24;
  // Beside the middle when a moon is there, and further out when several are one.
  for (const aside of [0, -0.23, 0.23, -0.3, 0.3]) {
    const x = wide * (0.5 + aside);
    const down = (x - wide / 2) ** 2 / (2 * ground.r);
    const isFree = !moons.some((moon) => Math.abs(moon.x - x) < moon.r + WIDE * 0.5 * cell && Math.abs(moon.y - y - down) < moon.r + TALL * 0.5 * cell);
    if (isFree) return { x, y: y + down, cell, from: head, to: top + down };
  }
  return null;
}
