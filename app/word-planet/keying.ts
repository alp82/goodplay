import { OPEN, WALL } from "./groups.ts";
import { lineOf } from "./hall.ts";
import { Keys } from "./hands.ts";
import type { Parts } from "./parts.ts";
import type { Hit } from "./play.ts";
import type { Turning } from "./turning.ts";

const KEYS = new Set(["ArrowUp", "ArrowDown", "Enter", "Escape", " ", "+", "=", "-"]);

/** The keyboard and a gamepad: arrows turn and go nearer or further, Enter opens, Escape goes out, and space throws the die. */
export class Keying {
  readonly #parts: Parts;
  readonly #turning: Turning;
  readonly #keys: Keys;
  /** The keyboard is what somebody uses now. */
  isOn = false;
  /** Which row of a wall they are on, from above. */
  #row = 1;
  /** The cover that Enter would open. */
  lit: Hit | null = null;
  /** Somebody has pressed one. */
  readonly #onTouch: () => void;
  readonly #isBusy: () => boolean;

  constructor(element: HTMLElement, { parts, turning, onTouch, isBusy }: { parts: Parts; turning: Turning; onTouch: () => void; isBusy: () => boolean }) {
    [this.#parts, this.#turning, this.#onTouch, this.#isBusy] = [parts, turning, onTouch, isBusy];
    this.#keys = new Keys(element, (way) => this.#steps(way), (key) => this.#key(key));
  }
  leave(): void {
    this.#keys.leave();
  }

  #steps(way: 1 | -1): boolean {
    this.#parts.play.veil.keyed();
    this.#onTouch();
    this.#parts.approach.moved(null);
    this.isOn = true;
    const now = performance.now();
    this.#parts.spin.stop(now, false);
    this.#turning.step(way, now);
    return true;
  }
  #key(key: string): boolean {
    const now = performance.now();
    const { approach, sky } = this.#parts;
    const { zoom } = approach;
    const wasOn = this.isOn;
    if (!KEYS.has(key) || this.#isAtEnd(key)) return false;
    this.#parts.play.veil.keyed();
    if (key === "Escape") return this.#escapes(now);
    this.#onTouch();
    if (key === " ") {
      if (!this.#isBusy()) this.#turning.throw(now);
      return true;
    }
    approach.moved(null);
    this.isOn = true;
    if (key === "Enter") this.#enter(now, wasOn);
    else if (key === "ArrowUp" && (sky.opened.isIn || (zoom.to === WALL && zoom.isThere))) this.#goesUp();
    else this.asks(key === "ArrowDown" || key === "-" ? -1 : 1, false, now);
    return true;
  }
  /** Nobody can go further out. */
  #isAtEnd(key: string): boolean {
    const { approach, sky } = this.#parts;
    return key === "ArrowDown" && approach.isWhole && !sky.opened.isIn;
  }
  /** The whole wall is there, so it leads through its rows, and from the highest to the lowest. */
  #goesUp(): void {
    const { side, sky, walls } = this.#parts;
    const { rows, above } = (sky.opened.isIn ? sky.opened.wall : walls.center).loop;
    const many = side ? 3 : Math.max(1, rows + above);
    this.#row = (Math.min(this.#row, many - 1) + many - 1) % many;
  }
  /** At the very outside there is nothing to leave, and the page may have it. */
  #escapes(now: number): boolean {
    const { approach, sky } = this.#parts;
    const isBack = sky.back();
    if (!isBack && approach.zoom.to === 0) return false;
    this.#onTouch();
    this.isOn = true;
    approach.moved(null);
    if (!isBack) approach.back(now);
    return true;
  }
  asks(by: 1 | -1, isOn: boolean, now: number): void {
    const { approach, sky } = this.#parts;
    if (!sky.asks(by, { isOn, at: null, now, gap: 9999 })) approach.asks(by, isOn, null, now, !isOn);
  }
  #enter(now: number, wasOn: boolean): void {
    const { approach, heard, round, sky } = this.#parts;
    const { to } = approach.zoom;
    if (sky.enter()) return;
    if (sky.opened.hasHand || to > 7.5) {
      // Whoever comes from the mouse first sees what is lit.
      if (wasOn && this.lit) heard.onGame(this.lit);
    } else if (to > 4.4) approach.visit(round.goal, now);
    else approach.asks(1, false, null, now, true);
  }

  /** Once in every picture. True while a key turns something. */
  tick(now: number, since: number): boolean {
    const { round, approach: { zoom }, spin } = this.#parts;
    if (this.#keys.goes !== 0 && !this.#isBusy()) this.asks(this.#keys.goes, true, now);
    const isOn = this.isOn && !spin.isRunning && !this.#parts.sky.opened.hasHand;
    round.litArea = isOn && zoom.to < 1 ? round.areas.findIndex(({ to }) => round.center < to) : -1;
    round.litLand = isOn && zoom.level === 1 ? round.landAt[round.center]! : -1;
    round.litWord = isOn && zoom.level > 1 ? round.center : -1;
    return this.#keys.tick(this.#turning.keyed, since);
  }
  /** From where on the game in the middle is the one that is meant: on the way to the wall already as soon as its tower is open. */
  get nearWall(): number {
    return this.#parts.approach.zoom.to > 7 ? 5.8 : 7.5;
  }
  /** Once everything lies where it is. The birds there answer as under a hand. */
  finds(): void {
    this.lit = this.#found();
    this.#parts.play.veil.near(this.lit);
  }
  #found(): Hit | null {
    const { play, round, side, sky, walls, approach: { zoom } } = this.#parts;
    if (sky.opened.hasHand) return sky.opened.coverAt(this.#row);
    if (zoom.at <= Math.max(OPEN + 0.2, this.nearWall)) return null;
    if (side) return play.hit(side.wall.keyed(walls.center, this.#row));
    const { loop, aside } = walls.center;
    return play.hit(round.spotOf(aside, lineOf(loop, this.#row))) ?? play.hit(round.spotOf(aside, 0));
  }
}
