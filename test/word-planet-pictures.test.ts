import { afterEach, expect, test, vi } from "vitest";
import { Pictures } from "../app/word-planet/pictures.ts";

afterEach(() => vi.unstubAllGlobals());

test("a resting planet skips the painter, then draws on the very next frame", () => {
  let step: FrameRequestCallback;
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => { step = next; });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  let quiet = true;
  const draw = vi.fn<(now: number, since: number, unseen?: boolean) => void>();
  const pictures = new Pictures(draw, () => quiet);
  let now = performance.now();
  const frames = (n: number) => {
    for (let k = 0; k < n; k++) step(now += 16);
  };
  frames(200);
  draw.mockClear();
  frames(600);
  expect(draw).not.toHaveBeenCalled();
  pictures.wake();
  frames(1);
  expect(draw).toHaveBeenLastCalledWith(now, 16);
  frames(200);
  draw.mockClear();
  quiet = false;
  frames(2);
  expect(draw).toHaveBeenCalledTimes(2);
  quiet = true;
  frames(200);
  draw.mockClear();
  pictures.draw(true);
  expect(draw).toHaveBeenCalledOnce();
  pictures.goOn();
  frames(1);
  expect(draw).toHaveBeenCalledTimes(2);
});
