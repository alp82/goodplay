import { clamp } from "./play.ts";
import type { Wheel } from "./wheel.ts";

/** A hand on something round. It measures how far the hand goes around, also over the lower side of a planet. */
export class Grip {
  readonly #wheel: Wheel;
  readonly #radius: number;
  #turn: number;
  #along: number;
  /** The press stopped something that ran, so it means nothing else. */
  readonly isCatch: boolean;

  constructor(wheel: Wheel, { ring, turn, radius, now, size }: { ring: number; turn: number; radius: number; now: number; size?: number }) {
    [this.#wheel, this.#radius, this.#turn, this.#along] = [wheel, radius, turn, turn * radius];
    // Whoever presses what only creeps to its place means it. A press only stops what really runs.
    const isQuick = Math.abs(wheel.speed) * wheel.rings[0]!.size > 260;
    this.isCatch = wheel.grab(ring, this.#along, now, size) && isQuick;
  }
  drag(turn: number, now: number): void {
    const by = turn - this.#turn;
    this.#turn = turn;
    this.#along += (by - Math.round(by / (2 * Math.PI)) * 2 * Math.PI) * this.#radius;
    this.#wheel.drag(this.#along, now);
  }
  release(now: number, throws = true): void {
    this.#wheel.release(now, throws);
  }
}

/** A key that is held for longer than this, in milliseconds, runs. */
const [RUNS, GOES] = [230, 240];
const GAMEPAD = [["Enter", 0], ["Escape", 1], [" ", 2], ["ArrowUp", 12], ["ArrowDown", 13], ["ArrowLeft", 14], ["ArrowRight", 15]] as const;

/** The arrow keys and a gamepad: a short press is one step, and a longer one runs. */
export class Keys {
  readonly #element: HTMLElement;
  readonly #step: (way: 1 | -1) => boolean;
  readonly #key: (key: string) => boolean;
  readonly #held = new Set<string>();
  readonly #pressed = new Set<string>();
  #heldFor = 0;
  #goesFor = 0;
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
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.target !== this.#element) return;
    if (event.repeat ? !this.#held.has(event.key) : !this.#press(event.key)) return;
    event.preventDefault();
    this.#held.add(event.key);
  };
  readonly #up = ({ key }: KeyboardEvent) => void this.#held.delete(key);
  readonly #lost = () => this.#held.clear();

  /** Buttons are told once. Gives how far a stick is pushed to the side. */
  #readPad(): number {
    const pad = document.activeElement === this.#element && document.hasFocus() ? navigator.getGamepads().find((entry) => entry?.mapping === "standard") : null;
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
    if (x !== 0 || this.#heldFor > RUNS) wheel?.push(clamp(x || side, -1, 1));
    else if (this.#heldFor === 0) wheel?.push(0);
    return this.#heldFor > 0;
  }
  leave(): void {
    this.#element.removeEventListener("keydown", this.#down);
    removeEventListener("keyup", this.#up);
    removeEventListener("blur", this.#lost);
  }
}
