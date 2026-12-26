import type { Seen } from "../back/landings.ts";
import { type Comes, THERE } from "./paint/glass.ts";
import type { CoverLook } from "./paint/looks.ts";
import { clamp, type Hit } from "./play.ts";
import { aside, type Goes, LOWER, type Near, type Part, PARTS, partWaits, ringGoes, rowGoes, settles, type Side, type Thing } from "./ripple.ts";
import { GAP } from "./sizes.ts";
import type { Drawn } from "./travel.ts";

/** How far one cover is from the next and one row from the next, in widths of a cover. */
const [NEXT, DOWN] = [1 + GAP, 1 / 0.75 + GAP];
/** A row in the same line as the opened cover, and that cover itself, are at most so far from it. */
const [IN_ROW, ITSELF] = [0.4, 0.3];
/** The longest step between two pictures, how long the shortest way takes, and the longest. After that everything is there, whatever still moves it. All in milliseconds. */
const [STEP, SHORTEST, LONGEST] = [50, 200, 2500];
/** So near nobody sees a difference: in pixels, and of the light. */
const [CLOSE, DIM] = [0.35, 0.012];
const PART_HASTE = 12;
const WAYS = ["x", "y", "size", "turn"] as const;

interface Item {
  kind: "own" | "row" | "ring";
  near: Near;
  goes: Goes;
  at: Thing;
  speed: Thing;
  /** Where it goes to, and where it hangs on the wall. */
  goal: Thing;
  hangs: Drawn;
}
interface Raw {
  game: number;
  hangs: Drawn;
  look: CoverLook;
}
/** The middle of the planet, and how large it is. */
export interface Around {
  x: number;
  y: number;
  r: number;
}
export interface Goal {
  /** The opened cover, where it hangs on the wall. Null when it hangs nowhere there. */
  own: Hit | null;
  seen: Pick<Seen, "page" | "light"> & { onCover?: Seen["onCover"] | undefined };
  around: Around;
  /** How high the window is. */
  high: number;
}

const still = (): Thing => ({ x: 0, y: 0, size: 0, turn: 0, seen: 0 });
const off = (one: Drawn, other: Drawn) => Math.hypot(one.x - other.x, one.y - other.y);

/**
 * Between a game's page and its wall every cover has two places: the one where the page shows it, and the one where it hangs. It goes from where it is now
 * to where it belongs, with a spring of its own. So whatever somebody does on the way counts at once and goes on from there.
 *
 *   landing.goes("wall", { own, seen, … })   true once all of it has come to rest
 *   landing.begin(since)                     in every picture, before anything is drawn
 *   landing.takes(game, hangs, look)         a cover, where it hangs. It waits until all of them are known
 *   landing.puts()                           and all of them are drawn, where they are by now
 *   landing.part("word")                     how much of something else is there
 *   landing.end()                            after everything
 *   landing.stops()                          nobody sees it, so nothing has to go anywhere
 *
 * When nobody is on the way `isOn` is false, and everything is drawn where it hangs.
 */
export class Landing {
  isOn = false;
  to: Side = "wall";
  readonly #draws: (game: number, at: Drawn, look: CoverLook) => void;
  readonly #isPhone: boolean;
  #goal: Goal = { own: null, seen: { page: { left: 0, top: 0, width: 1, turn: 0 }, light: () => 0 }, around: { x: 0, y: 0, r: 1 }, high: 0 };
  #raws: Raw[] = [];
  readonly #items = new Map<number, Item[]>();
  /** How much of each part is missing, and how fast that changes. */
  readonly #missing = Object.fromEntries(PARTS.map((part) => [part, [0, 0]])) as Record<Part, [number, number]>;
  #time = 0;
  #since = 0;
  /** This way has begun with everything at rest, and nothing of it is drawn yet. */
  #isFirst = false;
  /** Everything has had another goal until now. */
  #isTurned = false;
  #moves = false;
  #ends: ((hasLanded: boolean) => void) | null = null;

  constructor(draws: (game: number, at: Drawn, look: CoverLook) => void, isPhone: boolean) {
    [this.#draws, this.#isPhone] = [draws, isPhone];
  }

  goes(to: Side, goal: Goal): Promise<boolean> {
    this.#ends?.(false);
    if (!this.isOn) {
      this.#items.clear();
      for (const part of PARTS) this.#missing[part] = [to === "wall" ? 1 : 0, 0];
    }
    [this.#isFirst, this.#isTurned, this.isOn, this.to, this.#goal, this.#time] = [!this.isOn, true, true, to, goal, 0];
    return new Promise((resolve) => (this.#ends = resolve));
  }
  /** Everything is where it hangs, at once. */
  stops(): void {
    this.isOn = false;
    this.#ends?.(false);
    this.#ends = null;
  }
  /** Where a cover hangs that is drawn there on its way. */
  placeOf(drawn: Hit): Hit {
    const items = this.isOn ? (this.#items.get(drawn.game) ?? []) : [];
    const [item] = items.toSorted((a, b) => off(a.at, { ...drawn, size: 0, turn: 0 }) - off(b.at, { ...drawn, size: 0, turn: 0 }));
    return item ? { ...drawn, x: item.hangs.x, y: item.hangs.y, w: item.hangs.size, turn: item.hangs.turn } : drawn;
  }

  begin(since: number): void {
    [this.#raws, this.#since, this.#moves] = [[], Math.min(STEP, since), false];
    if (!this.isOn) return;
    this.#time += this.#since;
    for (const part of PARTS) {
      const goal = this.to === "wall" ? 0 : 1;
      const [missing, speed] = this.#missing[part];
      const [left, fast] = settles(missing - goal, speed, PART_HASTE, this.#past(partWaits(this.to, part)));
      this.#missing[part] = [goal + left, fast];
      this.#moves ||= Math.abs(left) > DIM;
    }
  }
  takes(game: number, hangs: Drawn, look: CoverLook): void {
    this.#raws.push({ game, hangs, look });
  }
  puts(): void {
    const raws = this.#raws;
    if (raws.length === 0) return;
    this.#raws = [];
    const own = this.#homeIn(raws);
    const all = raws.map((raw) => ({ raw, item: this.#itemOf(raw, own) }));
    const order = { ring: 0, row: 1, own: 2 };
    for (const { raw, item } of all.toSorted((a, b) => order[a.item.kind] - order[b.item.kind])) {
      this.#step(item, this.#goalOf(item, own));
      if (item.at.seen > 0.004) this.#draws(raw.game, item.at, { ...raw.look, turn: item.at.turn, alpha: item.at.seen });
      if (item.kind === "own") this.#goal.seen.onCover?.(item.at);
    }
    this.#isFirst = false;
  }
  part(part: Part): Comes {
    if (!this.isOn) return THERE;
    const missing = clamp(this.#missing[part][0], 0, 1);
    return { down: missing * LOWER * this.#goal.high, seen: 1 - missing };
  }
  end(): void {
    this.puts();
    if (!this.isOn) return;
    this.#isTurned = false;
    if ((this.#moves && this.#time < LONGEST) || this.#time < SHORTEST) return;
    this.isOn = false;
    this.#ends?.(true);
    this.#ends = null;
  }

  // --- Where everything belongs.
  /** Where the opened cover hangs in this picture. When it hangs nowhere everything goes around the place where the page has it. */
  #homeIn(raws: Raw[]): Drawn {
    const { own, seen: { page } } = this.#goal;
    if (!own) return { x: page.left + page.width / 2, y: page.top + page.width / 1.5, size: raws[0]!.hangs.size, turn: 0 };
    const home = { x: own.x, y: own.y, size: own.w, turn: own.turn ?? 0 };
    // The same game may hang there twice.
    const [hangs] = raws.filter(({ game }) => game === own.game).map((raw) => raw.hangs).toSorted((a, b) => off(a, home) - off(b, home));
    if (hangs) this.#goal.own = { ...own, x: hangs.x, y: hangs.y, w: hangs.size, turn: hangs.turn };
    return hangs ?? home;
  }
  /** The place that something would have if the wall were as near as the page: there the opened cover stands straight, and is as large as the page has it. */
  #onPage({ x, y, size, turn }: Drawn, own: Drawn): Drawn {
    const { page } = this.#goal.seen;
    const by = page.width / own.size;
    const [c, s, dx, dy] = [Math.cos(own.turn) * by, Math.sin(own.turn) * by, x - own.x, y - own.y];
    return { x: page.left + page.width / 2 + dx * c + dy * s, y: page.top + page.width / 1.5 + dy * c - dx * s, size: size * by, turn: turn - own.turn };
  }
  #nearOf(at: Drawn, own: Drawn): Near {
    const { x, y, r } = this.#goal.around;
    const turn = (one: Drawn) => Math.atan2(one.x - x, y - one.y);
    const high = (one: Drawn) => Math.hypot(one.x - x, one.y - y);
    // On a phone they hang straight, one beside the other.
    const along = (this.#isPhone ? at.x - own.x : (turn(at) - turn(own)) * r) / own.size / NEXT;
    const down = (this.#isPhone ? at.y - own.y : high(own) - high(at)) / own.size / DOWN;
    return { along, down, ring: Math.hypot(along, down * 1.25) };
  }
  #itemOf({ game, hangs }: Raw, own: Drawn): Item {
    const list = this.#items.get(game) ?? [];
    this.#items.set(game, list);
    const known = list.find((one) => off(one.hangs, hangs) < hangs.size * 0.9);
    if (known) {
      known.hangs = hangs;
      if (this.#isTurned) Object.assign(known, this.#kindOf(hangs, own));
      return known;
    }
    const kind = this.#kindOf(hangs, own);
    const item: Item = { ...kind, at: { ...hangs, seen: 1 }, speed: still(), goal: { ...hangs, seen: 1 }, hangs };
    if (this.#isFirst && this.to === "wall") item.at = this.#begins(item, own);
    list.push(item);
    return item;
  }
  #kindOf(hangs: Drawn, own: Drawn): Pick<Item, "kind" | "near" | "goes"> {
    const near = this.#nearOf(hangs, own);
    const kind = !this.#goal.own || Math.abs(near.down) > IN_ROW ? "ring" : Math.abs(near.along) < ITSELF ? "own" : "row";
    return { kind, near, goes: kind === "ring" ? ringGoes(this.to, near) : rowGoes(this.to, near) };
  }
  /** Where the page shows it. */
  #begins({ kind, near, hangs }: Item, own: Drawn): Thing {
    if (kind === "ring") return aside(hangs, own);
    return { ...this.#onPage(hangs, own), seen: kind === "own" ? 1 : this.#goal.seen.light(Math.abs(near.along)) };
  }
  #goalOf(item: Item, own: Drawn): Thing {
    if (this.to === "wall") return { ...item.hangs, seen: 1 };
    // The page has its own row, which stays dark until a hand is there.
    return { ...this.#begins(item, own), seen: item.kind === "own" ? 1 : 0 };
  }

  // --- One picture further.
  /** For how many seconds of this picture something has been on its way that sets out after `wait`. Without this they would start in groups, one with each picture. */
  #past(wait: number): number {
    return clamp(this.#time - wait, 0, this.#since) / 1000;
  }
  #step(item: Item, goal: Thing): void {
    const { at, speed, goes, goal: was } = item;
    // Whoever rolls the wall on the way takes all of it along.
    if (!this.#isTurned) for (const way of WAYS) at[way] += goal[way] - was[way];
    const [moving, lighting] = [this.#past(goes.wait), this.#past(goes.lit)];
    for (const way of WAYS) {
      const [left, fast] = settles(at[way] - goal[way], speed[way], goes.haste, moving);
      [at[way], speed[way]] = [goal[way] + left, fast];
      this.#moves ||= Math.abs(left) * (way === "turn" ? goal.size : 1) > CLOSE;
    }
    const [dark, fast] = settles(at.seen - goal.seen, speed.seen, goes.lights, lighting);
    [at.seen, speed.seen] = [clamp(goal.seen + dark, 0, 1), fast];
    this.#moves ||= Math.abs(dark) > DIM;
    item.goal = goal;
  }
}
