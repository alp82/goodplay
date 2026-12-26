import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { runInNewContext } from "node:vm";
import { CanFly } from "../app/planet/can-fly";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { hearLoss } from "../app/planet/lost.ts";

/** Whether the page has a planet, as its styles read it. */
let hasPlanet = true;
const page = { hidden: false, documentElement: { toggleAttribute: (_: string, is: boolean) => void (hasPlanet = is) } };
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

function open() {
  const canvas = new EventTarget();
  const heard: string[] = [];
  const stop = hearLoss(canvas as HTMLCanvasElement, { ends: () => heard.push("ends"), again: () => heard.push("again"), gone: () => heard.push("gone") });
  const says = (what: string) => {
    const event = new Event(`webglcontext${what}`, { cancelable: true });
    canvas.dispatchEvent(event);
    return event.defaultPrevented;
  };
  return { heard, stop, says };
}

test("a graphics card that comes back at once is asked for, and nobody gives up", () => {
  const { heard, says } = open();
  expect(says("lost"), "Without that a browser never gives it back").toBe(true);
  vi.advanceTimersByTime(1_000);
  says("restored");
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual(["ends", "again"]);
});

test("one that stays away is given up after a while, and is welcome also later", () => {
  const { heard, says } = open();
  says("lost");
  vi.advanceTimersByTime(60_000);
  expect([heard, hasPlanet]).toEqual([["ends", "gone"], false]);
  says("restored");
  expect([heard, hasPlanet]).toEqual([["ends", "gone", "ends", "again"], true]);
});

test("in a tab that nobody sees it has time, and whoever has left hears nothing", () => {
  const { heard, says, stop } = open();
  page.hidden = true;
  says("lost");
  vi.advanceTimersByTime(60_000);
  expect(heard).toEqual([]);
  page.hidden = false;
  vi.advanceTimersByTime(5_000);
  expect(heard).toEqual(["ends", "gone"]);
  says("lost");
  stop();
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
