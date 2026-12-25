import { describe, expect, test } from "vitest";
import { Onward } from "../app/planet/onward.ts";

/** A turn of the wheel, `at` in milliseconds. Outwards is what scrolls a page down. */
const turn = (at: number, deltaY: number, more: Partial<WheelEvent> = {}) => ({ timeStamp: at, deltaY, deltaX: 0, ctrlKey: false, shiftKey: false, preventDefault: () => {}, ...more }) as WheelEvent;

describe("whose a turn of the wheel is", () => {
  let isUp = false;
  const pushed: number[] = [];
  const onward = () => {
    [isUp, pushed.length] = [false, 0];
    return new Onward({ isCovered: () => isUp, onSpread: (by) => pushed.push(by) > 0 });
  };

  test("from the whole planet the first turn outwards moves the page, and so does all of that push", () => {
    const own = onward();
    expect([0, 16, 32, 900].map((at) => own.takes(turn(at, 100), true))).toEqual([true, true, true, true]);
  });

  test("what is left of the push that led out there stays with the planet until the wheel has rested", () => {
    const own = onward();
    expect(own.takes(turn(1000, 100), false)).toBe(false);
    expect([1100, 1200, 1400].map((at) => own.takes(turn(at, 100), true))).toEqual([false, false, false]);
    expect(own.takes(turn(1700, 100), true)).toBe(true);
  });

  test("nearer, to a side and a pinch are the planet's", () => {
    const own = onward();
    const turns = [turn(1000, -100), turn(2000, 10, { deltaX: 40 }), turn(3000, 100, { shiftKey: true }), turn(4000, 100, { ctrlKey: true })];
    expect(turns.map((event) => own.takes(event, true))).toEqual([false, false, false, false]);
  });

  test("with the list up the page has both ways, and a pinch pushes the list down", () => {
    const own = onward();
    isUp = true;
    expect([turn(1000, 100), turn(1010, -100)].map((event) => own.takes(event, false))).toEqual([true, true]);
    expect(own.takes(turn(1020, -4, { ctrlKey: true }), false)).toBe(true);
    expect(pushed).toEqual([25]);
    expect(own.takes(turn(1030, 4, { ctrlKey: true }), false)).toBe(false);
  });
});
