import { cornersOn } from "../app/planet/corners.ts";
import { ownList } from "../app/taste/store.ts";
import { afterEach, expect, test, vi } from "vitest";
import { Camera } from "../app/planet/camera.ts";
import type { Globe } from "../app/planet/globe.ts";
import type { Told } from "../app/planet/motion.ts";
import { Pilot } from "../app/planet/pilot.ts";

afterEach(() => vi.unstubAllGlobals());

/** Two covers, one straight ahead, one to its right. */
function fly(onOpen: Told["onOpen"]) {
  const canvas = Object.assign(new EventTarget(), { setPointerCapture: () => {}, style: {}, clientWidth: 1000, getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000 }) });
  let draw: FrameRequestCallback;
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  vi.stubGlobal("addEventListener", canvas.addEventListener.bind(canvas));
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { draw = next; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  const camera = Object.assign(new Camera(), {
    canvas, width: 1000, height: 800, landed: 1, dim: 1, album: {}, faces: [], risen: [-1, 0, -1, 0],
    crowd: { found: [0, 1], step: () => false, outOf: () => 1 },
    spotOf: (index: number) => ({ x: 500 + index * 200, y: 400, facing: 1 }),
    tallOf: () => 150, draw: () => {}, leave: () => {},
  });
  const labels = { draw: () => {}, leave: () => {} };
  const shown: number[] = [];
  const pilot = new Pilot(camera as unknown as Globe, { labels, names: labels } as unknown as ConstructorParameters<typeof Pilot>[1], { onShow: (id) => shown.push(id), onOpen, onOther: () => {} });
  const send = (type: string, fields: object) => canvas.dispatchEvent(Object.assign(new Event(type), fields));
  return { pilot, camera, shown, send, frame: (after: number) => draw(performance.now() + after) };
}

test("Enter opens the cover that the plate names under the pointer", () => {
  const opened: number[] = [];
  const { shown, send, frame } = fly((index) => opened.push(index));
  send("pointermove", { pointerType: "mouse", clientX: 700, clientY: 400 });
  frame(16);
  expect(shown).toEqual([1]);
  send("keydown", { key: "Enter" });
  expect(opened).toEqual([1]);
});

test('"+", also with Shift, and "=" lead nearer and "-" further, and what the browser does with them stays its own', () => {
  const { pilot, send } = fly(() => {});
  const zoom = vi.spyOn(pilot, "zoom");
  for (const key of ["+", "=", "-"]) for (const shiftKey of [false, true]) send("keydown", { key, shiftKey });
  expect(zoom.mock.calls.map(([by]) => by < 1)).toEqual([true, true, true, true, false, false]);
  send("keydown", { key: "+", ctrlKey: true });
  send("keydown", { key: "Enter", shiftKey: true });
  expect(zoom).toHaveBeenCalledTimes(6);
});

test("only the latest choice can open, and only while its planet is active", () => {
  const choices: (() => boolean)[] = [];
  const { pilot } = fly((_, current) => choices.push(current));
  pilot.press(0);
  pilot.press(1);
  expect(choices.map((current) => current())).toEqual([false, true]);
  pilot.sleep(true);
  pilot.sleep(false);
  expect(choices[1]!()).toBe(false);
  pilot.press(0);
  pilot.leave();
  expect(choices[2]!()).toBe(false);
});

test("the start of the next press cancels a late choice before the finger lifts", () => {
  const choices: (() => boolean)[] = [];
  const { pilot, send } = fly((_, current) => choices.push(current));
  pilot.press(0);
  send("pointerdown", { button: 0, pointerId: 1, clientX: 700, clientY: 400 });
  expect(choices[0]!()).toBe(false);
});

test("a turn past the last cover stays free under the hand and flies back on release", () => {
  const { camera, send, frame } = fly(() => {});
  Object.assign(camera.crowd, { middle: { lat: 0, lon: 0 }, isStill: true });
  camera.view.lon = Math.PI;
  camera.draw = () => camera.look();
  camera.spotOf = () => camera.screen([0, 0, 1]);
  send("keydown", { key: "ArrowRight" });
  frame(16);
  frame(32);
  expect(camera.view.lon).toBeGreaterThan(Math.PI);
  send("keyup", { key: "ArrowRight" });
  frame(48);
  frame(2000);
  expect(camera.spotOf(0).facing).toBeCloseTo(1);
  send("keydown", { key: "ArrowLeft" });
  frame(2016);
  expect(Math.cos(camera.view.lon)).toBeLessThan(1);
});

test("turning does not read the results again for saved corners", () => {
  const { pilot, camera } = fly(() => {});
  vi.stubGlobal("document", {});
  vi.stubGlobal("removeEventListener", () => {});
  ownList.say({ id: 1, name: "One" }, "loved");
  let reads = 0;
  camera.crowd.found = new Proxy([1, 2], { get: (array, key) => {
    if (key === "1") reads++;
    return Reflect.get(array, key);
  } });
  const stop = cornersOn({ pilot, cards: {}, games: { ids: [1, 2, 3] } } as unknown as Parameters<typeof cornersOn>[0]);
  const draw = () => pilot.onDrawn({ hovered: -1, shown: -1 });
  draw();
  reads = 0;
  draw();
  expect(reads).toBe(0);
  stop();
});

test("coming back to a close cover leaves it there even when its center lies beyond the line", () => {
  const { pilot, camera, frame } = fly(() => {});
  Object.assign(camera.crowd, { middle: { lat: 0, lon: 0 }, isStill: true });
  camera.view.high = 0.3;
  camera.spotOf = () => ({ x: 500, y: 805, facing: 1 });
  Object.assign(camera, { tallOf: () => 540 });
  pilot.sleep(true);
  pilot.sleep(false);
  frame(16);
  frame(2000);
  expect(camera.view.high).toBe(0.3);
});
