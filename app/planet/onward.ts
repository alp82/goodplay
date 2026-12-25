import type { Told } from "./motion.ts";

/** What throws a wheel before the whole planet is meant for the page, once it has rested there for so many milliseconds. */
const RESTED = 260;
/** So many pixels a pinch on a touchpad moves the list for one of its own. */
const PINCH = 6.25;

/** Whose a turn of the wheel is, the planet's or the page's. From the whole planet it goes on to the list below, as on any page. */
export class Onward {
  readonly #page: Pick<Told, "isCovered" | "onSpread">;
  /** When the planet itself was turned last. After that a new push has to begin. */
  #at = -Infinity;
  constructor(page: Pick<Told, "isCovered" | "onSpread">) {
    this.#page = page;
  }
  /** True when the page has it. `isWhole` says that nothing is further out. */
  takes(event: WheelEvent, isWhole: boolean): boolean {
    const { deltaX, deltaY, ctrlKey, shiftKey, timeStamp } = event;
    // What brought the list up takes it down again, and only then comes closer. A pinch on a touchpad says that it is a wheel with Ctrl, and would enlarge the page.
    if (this.#page.isCovered()) {
      if (!ctrlKey) return true;
      event.preventDefault();
      return deltaY < 0 && this.#page.onSpread(-deltaY * PINCH);
    }
    const isOut = isWhole && deltaY > 0 && deltaY >= Math.abs(deltaX) && !ctrlKey && !shiftKey;
    const goesOn = isOut && timeStamp - this.#at > RESTED;
    this.#at = goesOn ? -Infinity : timeStamp;
    return goesOn;
  }
}
