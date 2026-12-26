import { clamp } from "./play.ts";
import type { Ring, Wheel } from "./wheel.ts";

/**
 * A hand on something round. It measures how far the hand goes around, also over the lower side of a planet.
 * `far` says how many units of its ring lie between the front and a turn, so that what the hand took stays under it also while that grows or shrinks.
 */
export class Grip {
  readonly #wheel: Wheel;
  readonly #far: (turn: number) => number;
  readonly #ring: Ring;
  /** How large a unit was when the hand took it. The wheel counts in these. */
  readonly #size: number;
  #turn: number;
  #unit = 0;
  #begun = 0;
  #at = 0;
  #movedAt: number;
  /** The press stopped something that ran, so it means nothing else. */
  readonly isCatch: boolean;

  constructor(wheel: Wheel, { ring, turn, now, far }: { ring: number; turn: number; now: number; far: (turn: number) => number }) {
    [this.#wheel, this.#far, this.#turn, this.#ring, this.#movedAt] = [wheel, far, turn, wheel.rings[ring]!, now];
    this.#size = this.#ring.size;
    // Whoever presses what only creeps to its place means it. A press only stops what really runs.
    const isQuick = Math.abs(wheel.speed) * wheel.rings[0]!.size > 260;
    this.isCatch = wheel.grab(ring, 0, now) && isQuick;
    this.#unit = this.#ring.of(wheel.at);
    this.takes(turn);
  }
  /** Takes what is under it now. */
  takes(turn: number): void {
    [this.#turn, this.#at] = [turn, this.#wheel.at];
    this.#begun = this.#ring.of(this.#at) + this.#far(turn);
  }
  drag(turn: number, now: number): void {
    this.#movedAt = now;
    this.follow(turn, now);
  }
  /** The hand rests, and what it holds became smaller. */
  follow(turn: number, now: number): void {
    // Something else put another place on the wheel, and the wheel counts from there.
    if (Math.abs(this.#wheel.at - this.#at) > 1e-6) {
      this.#unit = this.#ring.of(this.#wheel.at);
      this.takes(this.#turn);
    }
    const by = turn - this.#turn;
    this.#turn += by - Math.round(by / (2 * Math.PI)) * 2 * Math.PI;
    this.#wheel.drag((this.#unit - this.#begun + this.#far(this.#turn)) * this.#size, now);
    this.#at = this.#wheel.at;
  }
  release(now: number, throws = true): void {
    this.#wheel.release(now, throws && now - this.#movedAt < 70);
  }
}

/** A key that is held for longer than this, in milliseconds, runs. */
const [RUNS, GOES] = [230, 240];
const GAMEPAD = [["Enter", 0], ["Escape", 1], [" ", 2], ["ArrowUp", 12], ["ArrowDown", 13], ["ArrowLeft", 14], ["ArrowRight", 15]] as const;
const PRESSES = new Set(["Enter", " "]);

/** The arrow keys and a gamepad: a short press is one step, and a longer one runs. */
export class Keys {
  readonly #element: HTMLElement;
  readonly #step: (way: 1 | -1) => boolean;
  readonly #key: (key: string) => boolean;
  readonly #held = new Set<string>();
  readonly #pressed = new Set<string>();
  #heldFor = 0;
  #goesFor = 0;
  /** The wheel that a key or a stick turns now. */
  #pushes: Wheel | null = null;
  /** 1 nearer or -1 further, while such a key stays down for longer than a press. */
  goes: 1 | 0 | -1 = 0;

  constructor(element: HTMLElement, step: (way: 1 | -1) => boolean, key: (key: string) => boolean) {
    [this.#element, this.#step, this.#key] = [element, step, key];
    element.addEventListener("keydown", this.#down);
    addEventListener("keyup", this.#up);
    addEventListener("blur", this.#lost);
  }
  /** One press is one step, however long it lasts. */
  #press(key: string): boolean {
    return key === "ArrowRight" || key === "ArrowLeft" ? this.#step(key === "ArrowRight" ? 1 : -1) : this.#key(key);
  }
  readonly #down = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    // A button on the planet keeps the keys that press it.
    if (event.target !== this.#element && PRESSES.has(event.key)) return;
    if (event.repeat ? !this.#held.has(event.key) : !this.#press(event.key)) return;
    event.preventDefault();
    this.#held.add(event.key);
  };
  readonly #up = ({ key }: KeyboardEvent) => void this.#held.delete(key);
  readonly #lost = () => this.#held.clear();

  /** Buttons are told once. Gives how far a stick is pushed to the side. */
  #readPad(): number {
    const pad = this.#element.contains(document.activeElement) && document.hasFocus() ? navigator.getGamepads().find((entry) => entry?.mapping === "standard") : null;
    if (!pad) return 0;
    for (const [key, at] of GAMEPAD) {
      const isDown = pad.buttons[at]?.pressed ?? false;
      if (isDown && !this.#pressed.has(key) && this.#press(key)) this.#held.add(key);
      if (isDown) this.#pressed.add(key);
      else if (this.#pressed.delete(key)) this.#held.delete(key);
    }
    const [x = 0] = pad.axes;
    return Math.abs(x) < 0.16 ? 0 : (x - Math.sign(x) * 0.16) / 0.84;
  }

  /** Once in every picture. True while a key turns a wheel. */
  tick(wheel: Wheel | null, since: number): boolean {
    const x = this.#readPad();
    const way = (more: string, less: string) => (this.#held.has(more) ? 1 : 0) - (this.#held.has(less) ? 1 : 0);
    const up = way("ArrowUp", "ArrowDown");
    this.#goesFor = up === 0 ? 0 : this.#goesFor + since;
    this.goes = this.#goesFor > GOES ? (up as 1 | 0 | -1) : 0;
    const side = way("ArrowRight", "ArrowLeft");
    this.#heldFor = x === 0 && side === 0 ? 0 : this.#heldFor + since;
    if (x !== 0 || this.#heldFor > RUNS) {
      wheel?.push(clamp(x || side, -1, 1));
      this.#pushes = wheel;
    } else if (this.#heldFor === 0) {
      // Something else may push it now, so it is let go only once.
      this.#pushes?.push(0);
      this.#pushes = null;
    }
    return this.#heldFor > 0;
  }
  leave(): void {
    this.#element.removeEventListener("keydown", this.#down);
    removeEventListener("keyup", this.#up);
    removeEventListener("blur", this.#lost);
  }
}
