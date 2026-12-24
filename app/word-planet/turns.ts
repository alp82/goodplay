/**
 * What a mouse wheel or a trackpad means. There is one for everything that a wheel leads through, so that its run-out never carries into the next thing.
 *
 *   const asked = turns.read(event);   one turn of the wheel, or one swipe, asks for one step. `isOn` says that somebody only goes on scrolling
 */
export type Asked =
  | { what: "step"; by: 1 | -1; isOn: boolean }
  /** A swipe that has only begun. */
  | { what: "lean"; by: number }
  | { what: "side"; by: number }
  /** How much larger. */
  | { what: "pinch"; by: number }
  | null;

/** 1 is nearer, -1 is further. */
export class Turns {
  /** The mouse wheel: when it last moved, which way, and how quickly it moved at its quickest in this one go. */
  #at = -9999;
  #way = 0;
  #least = Infinity;
  /** The trackpad. */
  #padAt = -9999;
  #sum = 0;
  #isDone = false;
  #strong = 0;
  #weak = Infinity;
  #peak = 0;
  #doneAt = 0;
  #axis: "x" | "y" | null = null;

  read(event: WheelEvent): Asked {
    const now = event.timeStamp;
    if (event.ctrlKey) {
      const { deltaY } = event;
      return Math.abs(deltaY) >= 50 ? this.#notch(deltaY < 0 ? 1 : -1, now) : { what: "pinch", by: Math.exp(-deltaY / 95) };
    }
    const isSide = event.shiftKey && event.deltaX === 0;
    if (now - this.#padAt > 160) this.#axis = null;
    if (!isSide && Math.abs(event.deltaX) + Math.abs(event.deltaY) > 1) this.#axis ??= Math.abs(event.deltaX) > Math.abs(event.deltaY) ? "x" : "y";
    if (isSide || this.#axis === "x") {
      this.#padAt = now;
      return { what: "side", by: isSide ? event.deltaY : event.deltaX };
    }
    const { pad, by } = wheelKind(event);
    if (by === 0) return null;
    return pad ? this.#swipe(-by, now) : this.#notch(by < 0 ? 1 : -1, now);
  }
  #notch(way: 1 | -1, now: number): Asked {
    const gap = now - this.#at;
    this.#at = now;
    if (way !== this.#way || gap > 280) {
      [this.#way, this.#least] = [way, Infinity];
      return { what: "step", by: way, isOn: false };
    }
    // A wheel that spins freely runs out slower and slower. A hand that wants more keeps about the same pace.
    const isRunOut = gap > this.#least * 1.7;
    this.#least = Math.min(gap, this.#least * 1.03);
    return isRunOut ? null : { what: "step", by: way, isOn: true };
  }
  #swipe(by: number, now: number): Asked {
    const size = Math.abs(by);
    const isTurned = size > 2 && this.#sum !== 0 && Math.sign(by) !== Math.sign(this.#sum);
    const isPaused = now - this.#padAt > 140;
    this.#padAt = now;
    this.#strong = isPaused || isTurned ? size : this.#strong * 0.6 + size * 0.4;
    if (this.#isDone) this.#weak = Math.min(this.#weak, this.#strong);
    // Its run-out only gets weaker. What gets stronger again is a new swipe.
    const isAgain = this.#isDone && now - this.#doneAt > 220 && this.#strong > this.#weak * 1.8 + 5;
    if (isPaused || isTurned || isAgain) [this.#sum, this.#isDone, this.#weak, this.#peak] = [0, false, Infinity, 0];
    this.#peak = Math.max(this.#peak, this.#strong);
    // Two fingers that go on and on.
    if (this.#isDone) return now - this.#doneAt > 400 && this.#strong > 0.6 * this.#peak && this.#strong > 4 ? { what: "step", by: by > 0 ? 1 : -1, isOn: true } : null;
    this.#sum += by;
    if (Math.abs(this.#sum) < 28) return { what: "lean", by };
    [this.#isDone, this.#doneAt] = [true, now];
    return { what: "step", by: by > 0 ? 1 : -1, isOn: false };
  }
}

let padAt = -9999;
/** Whether a wheel event comes from a trackpad, with how far it goes in pixels, or from a mouse wheel, with how many notches. */
function wheelKind(event: WheelEvent): { pad: boolean; by: number } {
  const { deltaMode } = event;
  const by = Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
  if (deltaMode !== 0) return { pad: false, by: Math.sign(by) * Math.max(1, Math.round(Math.abs(by) / (deltaMode === 1 ? 3 : 1))) };
  const told = (event as WheelEvent & { wheelDelta?: number }).wheelDelta ?? 0;
  const isNotch = Math.abs(by) >= 50 && told !== 0 && Math.abs(told) % 120 === 0 && event.timeStamp - padAt > 260 && (event.deltaX === 0 || event.deltaY === 0);
  if (isNotch) return { pad: false, by: Math.sign(by) * Math.max(1, Math.round(Math.min(Math.abs(told) / 120, Math.abs(by) / 100))) };
  padAt = event.timeStamp;
  return { pad: true, by };
}
