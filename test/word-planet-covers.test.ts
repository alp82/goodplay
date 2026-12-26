import { afterEach, expect, test, vi } from "vitest";
import { Covers } from "../app/word-planet/paint/covers.ts";

afterEach(() => vi.unstubAllGlobals());

test.each([[1200, 240, 40], [390, 90, 10]])("at %i pixels the overview needs no full-size arrays until a cover calls for one", (width, sharp, large) => {
  vi.stubGlobal("innerWidth", width);
  vi.stubGlobal("innerHeight", 900);
  const stores: number[][] = [];
  const noop = () => {};
  const gl = {
    createTexture: () => ({}), activeTexture: noop, bindTexture: noop, texParameteri: noop,
    texStorage3D: (_: number, levels: number, _format: number, w: number, h: number, depth: number) => stores.push([levels, w, h, depth]),
  };
  const worker = { postMessage: vi.fn<() => void>() };
  const covers = new Covers(gl as unknown as WebGL2RenderingContext, { workers: [worker as unknown as Worker], map: "", games: { places: [null], colors: [], images: ["one"] } });
  const frame = (now: number) => {
    covers.begin(now);
    covers.want(0, 360);
    covers.end(false);
  };
  frame(1);
  expect(stores.slice(2)).toEqual([[1, 1, 1, 1]]);
  frame(100);
  expect(stores.slice(3)).toEqual([[2, 264, 352, sharp]]);
  frame(300);
  frame(500);
  expect(stores.slice(4)).toEqual([[2, 528, 704, large]]);
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
});
