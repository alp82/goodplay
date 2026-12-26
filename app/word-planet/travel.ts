import type { Place } from "./groups.ts";
import type { Look } from "./look.ts";
import { clamp, mix, type Point, smooth } from "./play.ts";
import { LANDS } from "./words.ts";

/** Milliseconds in which everything goes to its new place. What goes has gone after a part of that, and by then what is new is on its way: from when to when it comes. */
const [TAKES, GONE, COMES] = [520, 0.5, [0.12, 0.85]] as const;
/** How small a thing is when it has gone, and when it comes. */
const SMALL = 0.55;

/** A name that comes so much higher or lower, in sizes of its letters, takes no way there. */
const FAR = 1.7;
/** The same for one that comes so much further left or right, where names stand in columns beside each other. */
const ASIDE = 3;
/** Names lie close together, so that one has gone before another one comes to its place. */
const NAMES = { gone: 0.36, comes: [0.3, 0.85] } as const;

/** Where something is drawn: its middle, how wide or how high it is, and how far it is turned. */
export interface Drawn extends Point {
  size: number;
  turn: number;
}
/** What it is, the same before and after a change. `word` is the number of its word among all of them, if it belongs to one. */
export interface Known {
  key: string;
  word?: number;
}
type Paint = (at: Drawn, alpha: number) => void;
/** The same around the planet, so that things go along its edge and not through it. */
interface Around {
  a: number;
  h: number;
  size: number;
  turn: number;
}
interface Kept extends Around {
  what: string;
  word: number | undefined;
  paint: Paint;
}
/** How far each word is turned from the front, by its number, and from which turn on nothing is in sight. */
export interface Turned {
  of: Map<number, number>;
  end: number;
  /** Names stand in columns, and one that goes sideways would cross them. */
  hasColumns?: boolean;
}

const near = (a: number) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
/** How much of the way is left. It begins and ends softly. */
const leftAt = (t: number): number => (1 - t) ** 3 * (1 + 3 * t);

/** Where an area begins on the ground. */
interface Wedge {
  what: Place;
  turn: number;
}
/** All areas in the order in which they lie around the planet. */
const AROUND = [...new Set(LANDS.map(({ area }) => area))];
function beginOf(turns: Map<Place, number>, what: Place): number {
  const at = AROUND.indexOf(what);
  for (let k = 0; k < AROUND.length; k += 1) {
    const turn = turns.get(AROUND[(at + k) % AROUND.length]!);
    if (turn !== undefined) return turn;
  }
  return 0;
}

/**
 * When a filter changes, what stays goes from where it was to where it belongs then, what has no place any more goes, and what is new comes from the side where its word was.
 * Everything has its new place at once, and only the picture is behind. So whatever turns goes on turning, and a hand finds things where they are drawn.
 */
export class Travel {
  readonly #isCalm: boolean;
  /** Where the planet is in this picture. */
  #look: () => Pick<Look, "x" | "y" | "r"> = () => ({ x: 0, y: 0, r: 1 });
  #now = 0;
  #since = -Infinity;
  #swap: (() => void) | null = null;
  /** Where everything was drawn before the change, and where it is drawn in the picture that comes last before the next one. */
  #from = new Map<string, Kept>();
  #kept = new Map<string, Kept>();
  /** How far each thing was from its new place when the change came, or null for what comes. */
  readonly #off = new Map<string, Around | null>();
  readonly #met = new Set<string>();
  /** Names that go where they were and come where they are now. */
  readonly #jumps = new Set<string>();
  /** Where each area began on the ground before the change, and where it does in this picture. */
  #wedges = new Map<Place, number>();
  #drawn = new Map<Place, number>();
  #was: Turned = { of: new Map(), end: 0 };
  #is: Turned = { of: new Map(), end: 0 };
  constructor(isCalm: boolean) {
    this.#isCalm = isCalm;
  }
  /** From 0 to 1, how far the last change has come. */
  get t(): number {
    return clamp((this.#now - this.#since) / TAKES, 0, 1);
  }
  /** Something may still be on its way. */
  isOn = false;

  /** `swap` puts everything in its new place, once the picture is drawn that says where it was. Of two that come at once the last one counts, and null takes back what waits. */
  begin(swap: (() => void) | null): void {
    this.#swap = swap;
  }
  /** Once in every picture, before anything is drawn. */
  tick(now: number, look: () => Pick<Look, "x" | "y" | "r">): void {
    [this.#now, this.#look] = [now, look];
    this.#met.clear();
    if (this.isOn && this.t === 1) this.#clear();
  }
  #clear(): void {
    this.isOn = false;
    this.#from = new Map();
    this.#off.clear();
    this.#jumps.clear();
  }
  /** And after that. `turns` says where the words are. True when there was a change. */
  ends(turns: () => Turned): boolean {
    const swap = this.#swap;
    if (!swap) return false;
    this.#swap = null;
    this.#was = turns();
    swap();
    this.#is = turns();
    this.#off.clear();
    this.#jumps.clear();
    this.isOn = !this.#isCalm;
    this.#from = this.#kept;
    this.#kept = new Map();
    this.#wedges = this.#drawn;
    this.#since = this.#now;
    return true;
  }

  /** Draws something where it is on its way to that place. */
  draw({ key, word }: Known, at: Drawn, paint: Paint): void {
    const [isOn, isLast] = [this.isOn, this.#swap !== null && !this.#isCalm];
    if (!isOn && !isLast) return paint(at, 1);
    const known = this.#met.has(key) ? `${key} again` : key;
    this.#met.add(known);
    const own = this.#around(at);
    let alpha = 1;
    if (isOn) {
      const { t } = this;
      const off = this.#offOf(known, word, own);
      if (off) for (const what of ["a", "h", "size", "turn"] as const) own[what] += off[what] * leftAt(t);
      else {
        const [from, to] = key[0] === "n" ? NAMES.comes : COMES;
        alpha = smooth(from, to, t);
        own.size *= mix(SMALL, 1, alpha);
      }
    }
    const place = isOn ? this.#place(own) : at;
    if (isLast) this.#kept.set(known, { ...own, what: known[0]!, word, paint });
    paint(place, alpha);
  }
  #offOf(key: string, word: number | undefined, own: Around): Around | null {
    const known = this.#off.get(key);
    if (known !== undefined) return known;
    const from = this.#from.get(key);
    // A word that comes to another part of its column, or to another column, would cross all others on its way.
    const inColumn = this.#inColumn(key[0]!, word);
    const isFar = key[0] === "n" && from !== undefined && (Math.abs(from.h - own.h) > FAR * own.size || (inColumn && Math.abs(near(from.a - own.a)) * this.#look().r > ASIDE * own.size));
    if (isFar) this.#jumps.add(key);
    let off: Around | null = from && !isFar ? { a: near(from.a - own.a), h: from.h - own.h, size: from.size - own.size, turn: near(from.turn - own.turn) } : null;
    const [was, is] = word === undefined ? [] : [this.#was.of.get(word), this.#is.of.get(word)];
    // It was there before, only not in sight.
    if (!from && !inColumn && was !== undefined && is !== undefined && Math.abs(was) >= this.#was.end) off = { a: clamp(was, -this.#was.end, this.#was.end) - is, h: 0, size: 0, turn: 0 };
    this.#off.set(key, off);
    return off;
  }
  #inColumn(what: string, word: number | undefined): boolean {
    return what === "n" && word !== undefined && this.#is.hasColumns === true;
  }
  /** What has no place any more, of those whose key begins so. If its word is only out of sight, it goes there. */
  leaves(what: string): void {
    if (!this.isOn) return;
    const { t } = this;
    const gone = smooth(0, what === "n" ? NAMES.gone : GONE, t);
    for (const [key, { word, paint, what: own, ...from }] of this.#from) {
      if (own !== what || (this.#met.has(key) && !this.#jumps.has(key))) continue;
      const is = word === undefined ? undefined : this.#is.of.get(word);
      if (is !== undefined && Math.abs(is) >= this.#is.end && !this.#inColumn(own, word)) {
        const was = (word === undefined ? undefined : this.#was.of.get(word)) ?? 0;
        paint(this.#place({ ...from, a: from.a + (clamp(is, -this.#is.end, this.#is.end) - was) * (1 - leftAt(t)) }), 1);
      } else if (gone < 1) paint(this.#place({ ...from, size: from.size * mix(1, SMALL, gone) }), 1 - gone);
    }
  }

  /** Where each area begins on the ground. One that has gone, or wasn't there yet, is as narrow as nothing where the next one begins. */
  wedges(now: Wedge[]): Wedge[] {
    if (!this.isOn && !this.#swap) return now;
    const is = new Map(now.map(({ what, turn }) => [what, turn]));
    const all = this.isOn ? AROUND.flatMap((what) => {
      const [to, from] = [beginOf(is, what), beginOf(this.#wedges, what)];
      const off = near(from - to) * leftAt(this.t);
      return is.has(what) ? now.filter((one) => one.what === what).map(({ turn }) => ({ what, turn: turn + off })) : this.#wedges.has(what) ? [{ what, turn: to + off }] : [];
    }) : now;
    if (this.#swap && !this.#isCalm) this.#drawn = new Map(all.map(({ what, turn }) => [what, turn]));
    return all;
  }

  #around({ x, y, size, turn }: Drawn): Around {
    const { x: cx, y: cy, r } = this.#look();
    const a = Math.atan2(x - cx, cy - y);
    return { a, h: Math.hypot(x - cx, y - cy) - r, size, turn: turn - a };
  }
  #place({ a, h, size, turn }: Around): Drawn {
    const { x, y, r } = this.#look();
    return { x: x + Math.sin(a) * (r + h), y: y - Math.cos(a) * (r + h), size: Math.max(0, size), turn: turn + a };
  }
}
