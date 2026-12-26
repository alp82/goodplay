import type { Place } from "../groups.ts";
import { clamp, type Play, smooth } from "../play.ts";
import type { Round } from "../round.ts";
import { Wall } from "../walls.ts";
import { type Word, wordAt } from "../words.ts";
import { Merge } from "./merge.ts";
import type { KeptMoon, Moon, Orb } from "./moon.ts";
import { FORM } from "./shape.ts";
import { Seats } from "./seats.ts";

/** So many are in the sky at most, and on a phone. */
const [MOST, MOST_PHONE] = [5, 3];
/** So many can be one, because an address holds no more. */
const TOGETHER = 3;
/** With fewer games in common two stay two, unless somebody joins them by hand. */
const FEW = 6;
/** How long two wait for each other, in milliseconds. */
const WAITS = 6000;
/** So many walls are remembered. */
const KEPT = 40;
/** How large they are when there are one, two, three …, in pixels of the window that it was drawn for. On a phone those that are one are smaller. */
const SIZES = [152, 152, 144, 128, 112];
const [SIZES_PHONE, SIZES_PHONE_ONE] = [[36, 34, 30], [34, 34, 30]];

/** Where the edge of the planet is below them when one stands before its columns, in parts of the window. */
const EDGE = 0.545;

/** Two that will become one as soon as it is known what they share. */
interface Falls {
  one: Moon;
  other: Moon;
  until: number;
  isOn: boolean;
  /** For how long they are one already. */
  met: number;
}

/** The moons in the sky: which there are, who is one with whom, and where each wants to be. */
export class Moons {
  list: Moon[] = [];
  readonly merge: Merge<Moon>;
  readonly round: Round;
  readonly play: Play;
  /** Somebody else has to know when moons have become one. */
  onJoined: () => void = () => {};
  readonly #walls = new Map<string, Wall>();
  readonly #seats: Seats;
  #falls: Falls | null = null;
  #stamp = 0;

  constructor(play: Play, round: Round) {
    [this.play, this.round] = [play, round];
    this.merge = new Merge<Moon>({
      count: (list) => (list.length > TOGETHER ? 0 : this.wall(list).count), calm: play.calm, form: FORM, range: play.isPhone ? 1.5 : 1.15, tear: play.isPhone ? 0.62 : 1,
      felt: (what, at) => {
        if (what === "parted") play.moments.tell({ what, at });
        else play.moments.tell({ what, at, areas: this.#areasAt(at) });
      },
    });
    this.#seats = new Seats(this);
  }
  #areasAt({ x, y }: { x: number; y: number }): Place[] {
    const group = this.merge.groups.toSorted((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    return group?.list.map(({ own }) => own.word.area) ?? [];
  }
  /** The games of a moon, or those that several have in common. */
  wall(moons: Moon[]): Wall {
    return this.wallOf(moons.map(({ word }) => word));
  }
  wallOf(words: Word[]): Wall {
    const own = words.map(({ at }) => at).toSorted((a, b) => a - b);
    const key = own.join();
    let wall = this.#walls.get(key);
    if (!wall) this.#walls.set(key, (wall = new Wall(this.round, own, 2)));
    return wall.lays();
  }

  /** Those that stay. */
  get here(): Moon[] {
    return this.list.filter(({ isGoing }) => !isGoing);
  }
  has(k: number): boolean {
    return this.here.some((moon) => moon.k === k);
  }
  find(k: number): Moon | undefined {
    return this.here.find((moon) => moon.k === k);
  }
  /** While one looks at a word, they wait small in the corners. */
  get parked(): number {
    return this.play.isPhone ? 0 : smooth(5.05, 5.95, this.round.look.z);
  }
  sizeOf({ with: others }: Moon): number {
    const [count, { s }] = [this.here.length, this.round.look];
    if (this.play.isPhone) return (others.size > 0 ? SIZES_PHONE_ONE : SIZES_PHONE)[clamp(count, 1, MOST_PHONE) - 1]! * s;
    // Between the page's head and the covers at the planet's edge, also in a low window.
    const room = (this.play.tall * EDGE - (this.round.isLow ? 122 : 94) - 106 * s) / 2.16;
    return Math.max(24, Math.min(room, SIZES[clamp(count, 1, MOST) - 1]! * s)) * (others.size > 1 ? 0.76 : 1) * (1 - 0.5 * this.parked);
  }

  /** A word comes up as a moon from where it was. Those beside whom it is wanted stay. */
  raise(k: number, from: Orb, x: number, beside: Moon[] = []): Moon {
    const { play, round, merge } = this;
    const word = round.words[k]!;
    const moon: Moon = { word, k, x: from.x, y: from.y, wish: { x: x + 0.01 * k, y: 200 }, r: from.r, up: 0, speed: 0, from, isGoing: false, with: new Set(), stays: false, light: 0, seen: { ...from } };
    if (this.here.length >= (play.isPhone ? MOST_PHONE : MOST)) this.#makesRoom(beside);
    this.list.push(moon);
    // One that has thousands of games is slow beside one that has few.
    merge.add(moon, { x: moon.x, y: moon.y, size: this.sizeOf(moon), mass: clamp(Math.sqrt(play.book.count(word.at) / 400), 0.5, 3) });
    this.#lights();
    return moon;
  }
  /** The oldest one goes home, and one of those that nobody has done anything with before all others. */
  #makesRoom(beside: Moon[]): void {
    const here = this.here.filter((one) => !beside.includes(one));
    const old = here.find((one) => !one.stays && one.with.size === 0) ?? here[0];
    if (old) for (const one of [old, ...old.with]) this.letGo(one);
  }
  /** Other words have games now. A moon that has none any more goes home. */
  changes(): void {
    for (const moon of this.list) moon.k = this.round.placeOf(moon.word.at);
    for (const moon of this.here) if (!this.round.has(moon.word.at)) this.letGo(moon);
    this.#lights();
  }
  letGo(moon: Moon): void {
    if (!moon.isGoing) this.play.moments.tell({ what: "home", at: { x: moon.seen.x, y: moon.seen.y }, areas: [moon.word.area] });
    moon.isGoing = true;
    this.merge.remove(moon);
    this.sync(false);
    this.#lights();
  }
  #lights(): void {
    this.round.caught = new Set(this.here.map(({ k }) => k));
  }

  /** It is caught: from here on it is a moon, under the hand if there is one, and the one before it comes to it. */
  take(k: number, from: Orb, isHeld: boolean): Moon {
    const { play, here, merge } = this;
    const left = here.filter(({ wish }) => wish.x < play.wide / 2).length;
    const moon = this.raise(k, from, play.wide * (left * 2 > here.length ? 0.72 : 0.28));
    moon.up = 1;
    const body = merge.body(moon);
    if (body) Object.assign(body, { r: from.r, vy: isHeld ? 0 : -260 });
    play.moments.tell({ what: "caught", at: { x: from.x, y: from.y }, areas: [moon.word.area] });
    // Whom somebody has pulled apart stays alone.
    const other = here.findLast((one) => !one.isGoing && !one.stays && one.with.size === 0);
    if (other) {
      // They stand beside each other first, so that one sees them come together, or that they stay two.
      const aside = (other.wish.x < play.wide / 2 ? 3 : -3) * this.sizeOf(moon);
      moon.wish = { x: clamp(other.wish.x + aside, 60, play.wide - 60), y: other.wish.y };
      this.#falls = { one: moon, other, until: performance.now() + WAITS, isOn: false, met: 0 };
    }
    return moon;
  }
  /** These words as moons that are one, whether they are up there already or not. */
  gather(places: number[]): Moon[] {
    const { wide, tall } = this.play;
    const known = places.flatMap((k) => this.find(k) ?? []);
    const middle = known[0]?.wish.x ?? wide / 2;
    const all: Moon[] = [];
    for (const [at, k] of places.entries()) {
      const x = middle + (at - (places.length - 1) / 2) * 80;
      all.push(this.find(k) ?? Object.assign(this.raise(k, { x, y: tall * 0.3, r: 40 }, x, [...known, ...all]), { up: this.play.calm ? 1 : 0.3 }));
    }
    this.join(all);
    return all;
  }
  /** Whether it is on its way to another one. */
  falls(moon: Moon): boolean {
    return this.#falls?.one === moon || this.#falls?.other === moon;
  }
  #fall(since: number, now: number): void {
    const falls = this.#falls;
    if (!falls) return;
    const { play, merge } = this;
    const { one, other } = falls;
    const isUp = play.calm || (merge.held === null && [one, other].every((own) => own.up > 0.8 && Math.abs(merge.body(own)?.vy ?? 999) < 90));
    const both = this.wall([one, other]).count;
    if (!falls.isOn && isUp && (both ?? 0) >= FEW) {
      if (play.calm) merge.join([one, other]);
      falls.isOn = play.calm || merge.fall(one, other);
    }
    if (one.with.has(other)) falls.met += since;
    if (now > falls.until || falls.met > 900 || (both !== null && both < FEW) || one.isGoing || other.isGoing) this.#falls = null;
  }

  /** Who is one with whom, for everybody else. */
  sync(isByHand: boolean): void {
    if (this.#stamp === this.merge.stamp) return;
    this.#stamp = this.merge.stamp;
    let hasJoined = false;
    for (const moon of this.list) {
      const group = this.merge.body(moon)?.group ?? null;
      const before = moon.with;
      moon.with = new Set((group?.list ?? []).map(({ own }) => own).filter((one) => one !== moon));
      // Everybody stays about where it is now.
      if (before.size !== moon.with.size) moon.wish = { x: group ? group.x : moon.x, y: moon.y };
      if (moon.with.size > before.size) moon.stays = false;
      else if (isByHand && [...before].some((one) => !one.isGoing && !moon.with.has(one))) {
        moon.stays = true;
        this.play.hints.did("part");
      }
      hasJoined ||= moon.with.size > before.size;
    }
    if (isByHand && hasJoined) {
      this.play.hints.did("join");
      this.onJoined();
    }
  }
  /** These are one from now on. */
  join(list: Moon[]): void {
    if (list.length > 1) this.merge.join(list);
    this.sync(false);
  }

  /** Where everybody is after this picture. */
  settle(since: number, now: number): void {
    this.#fall(since, now);
    this.#seats.place();
    this.merge.tick(since);
    this.sync(true);
    for (const moon of this.list) {
      const body = this.merge.body(moon);
      if (body) [moon.x, moon.y, moon.r] = [body.x, body.y, body.r];
      this.#rises(moon, since / 1000);
    }
    this.list = this.list.filter(({ isGoing, up }) => !isGoing || up > 0.012);
    if (this.#walls.size > KEPT) this.#walls.clear();
    // Two that stand in the sky fetch what they share before anybody joins them.
    if (this.here.length === 2) void this.wall(this.here).games;
  }
  /** Up from the planet, and down again. */
  #rises(moon: Moon, seconds: number): void {
    const aim = moon.isGoing ? 0 : 1;
    if (this.play.calm) return void (moon.up = aim);
    const away = moon.up - aim;
    const more = (moon.speed + 9.5 * away) * seconds;
    const fades = Math.exp(-9.5 * seconds);
    [moon.up, moon.speed] = [aim + (away + more) * fades, (moon.speed - 9.5 * more) * fades];
  }

  // --- For whoever comes back.
  get kept(): KeptMoon[] {
    return this.here.map(({ word, x, with: others, stays }) => ({ word: word.address, x: x / this.play.wide, with: [...others].map((one) => one.word.address), stays }));
  }
  /** They are there again, without a way there. */
  put(kept: KeptMoon[]): void {
    const { play } = this;
    const all = new Map<string, Moon>();
    for (const { word: address, x, stays } of kept) {
      const word = wordAt(address);
      if (!word) continue;
      const at = { x: x * play.wide, y: play.tall * 0.3, r: 60 };
      all.set(address, Object.assign(this.raise(this.round.placeOf(word.at), at, at.x), { up: 1, stays }));
    }
    for (const { word, with: others } of kept) this.join([word, ...others].flatMap((address) => all.get(address) ?? []));
  }
}
