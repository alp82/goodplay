import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runInNewContext } from "node:vm";
import { CanFly } from "../app/planet/can-fly";
import { afterEach, beforeEach, expect, test, vi } from "vitest";

/** Whether the page has a planet, as its styles read it. */
let hasPlanet = true;
const page = { hidden: false, createElement: () => ({ getContext: () => card }), documentElement: { toggleAttribute: (_: string, is: boolean) => void (hasPlanet = is) } };
beforeEach(() => {
  vi.useFakeTimers();
  [page.hidden, hasPlanet] = [false, true];
  vi.stubGlobal("document", page);
  vi.stubGlobal("WebGL2RenderingContext", vi.fn());
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

/** What a canvas gets when it asks for a graphics card. */
let card: { isContextLost: () => boolean; getExtension: () => null } | null = null;
const CARD = { isContextLost: () => false, getExtension: () => null };
/** Every page begins without a loss. */
async function open() {
  vi.resetModules();
  const { failed, hearLoss } = await import("../app/planet/lost.ts");
  const canvas = new EventTarget();
  const heard: string[] = [];
  card = null;
  const loss = hearLoss({ ends: () => heard.push("ends"), again: () => heard.push("again"), gone: () => heard.push("gone") });
  loss.hears(canvas as HTMLCanvasElement);
  const says = (what: string) => {
    const event = new Event(`webglcontext${what}`, { cancelable: true });
    canvas.dispatchEvent(event);
    return event.defaultPrevented;
  };
  /** A start that failed after the browser had taken the card away. */
  const breaks = () => loss.fails(failed({ ...CARD, isContextLost: () => true } as unknown as WebGL2RenderingContext, new Error("program")));
  return { heard, loss, says, breaks };
}

test("a graphics card that comes back at once is asked for, and nobody gives up", async () => {
  const { heard, says } = await open();
  expect(says("lost"), "Without that a browser never gives it back").toBe(true);
  vi.advanceTimersByTime(200);
  says("restored");
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual(["ends", "again"]);
});

test("where the browser tells nothing, another canvas has one as soon as there is one", async () => {
  const { heard, says } = await open();
  says("lost");
  vi.advanceTimersByTime(1_000);
  expect(heard).toEqual([]);
  card = CARD;
  vi.advanceTimersByTime(400);
  expect([heard, hasPlanet]).toEqual([["ends", "again"], true]);
});

test("one that stays away is given up after a while, and is welcome also later", async () => {
  const { heard, says } = await open();
  says("lost");
  vi.advanceTimersByTime(60_000);
  expect([heard, hasPlanet]).toEqual([["ends", "gone"], false]);
  says("restored");
  expect([heard, hasPlanet]).toEqual([["ends", "gone", "ends", "again"], true]);
});

test("a start that breaks off with the card has another one, and one that breaks every time ends", async () => {
  const { heard, breaks } = await open();
  card = CARD;
  const pauses = [];
  while (!heard.includes("gone") && pauses.length < 9) {
    const before = heard.length;
    breaks();
    let pause = 0;
    for (; heard.length === before; pause += 100) vi.advanceTimersByTime(100);
    pauses.push(pause);
  }
  expect(pauses).toEqual([300, 900, 2_800, 300]);
  expect([heard, hasPlanet]).toEqual([["ends", "again", "ends", "again", "ends", "again", "ends", "gone"], false]);
});

test("losses that lie far apart have nothing to do with each other", async () => {
  const { heard, breaks } = await open();
  card = CARD;
  for (let k = 0; k < 6; k += 1) {
    breaks();
    vi.advanceTimersByTime(70_000);
  }
  expect(heard).toEqual(Array.from({ length: 6 }, () => ["ends", "again"]).flat());
});

test("a start that fails for another reason leaves the list at once, and gives the card back", async () => {
  const { heard, loss } = await open();
  const { failed } = await import("../app/planet/lost.ts");
  const loseContext = vi.fn<() => void>();
  loss.fails(failed({ ...CARD, getExtension: () => ({ loseContext }) } as unknown as WebGL2RenderingContext, new Error("network")));
  expect([hasPlanet, loseContext.mock.calls.length]).toEqual([false, 1]);
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual([]);
});

test("a browser that has no card for the first who asks is asked once more, and then the list is there", async () => {
  for (const comes of [true, false]) {
    const { heard, loss } = await open();
    const { failed } = await import("../app/planet/lost.ts");
    hasPlanet = true;
    loss.fails(failed(null));
    expect(hasPlanet, "Quietly").toBe(true);
    if (comes) card = CARD;
    vi.advanceTimersByTime(300);
    expect([heard, hasPlanet]).toEqual(comes ? [["ends", "again"], true] : [["ends", "gone"], false]);
  }
});

test("in a tab that nobody sees it has time, and whoever has left hears nothing", async () => {
  const { heard, says, loss } = await open();
  page.hidden = true;
  says("lost");
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual([]);
  page.hidden = false;
  vi.advanceTimersByTime(5_000);
  expect(heard).toEqual(["ends", "gone"]);
  says("lost");
  const looks = vi.spyOn(page, "hidden", "get").mockReturnValue(true);
  vi.advanceTimersByTime(3_000);
  expect(looks.mock.calls.length, "Also after its last try it looks only now and then").toBeLessThan(12);
  looks.mockRestore();
  loss.stop();
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual(["ends", "gone"]);
  expect(hasPlanet, "The next page may try").toBe(true);
});

test("the inline script gives back the list if the application never arrives", () => {
  const script = renderToStaticMarkup(createElement(CanFly)).replace(/^<script[^>]*>/, "").split("</")[0]!;
  const dataset: Record<string, string> = {};
  runInNewContext(script, { window: { WebGL2RenderingContext: true }, document: { documentElement: { dataset } }, setTimeout });
  expect(dataset).toHaveProperty("planet");
  vi.advanceTimersByTime(60_000);
  expect(dataset).not.toHaveProperty("planet");
});
