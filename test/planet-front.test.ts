import { expect, test } from "vitest";
import { Camera } from "../app/planet/camera.ts";
import { Crowd, type Space } from "../app/planet/crowd.ts";
import type { Ground } from "../app/planet/ground.ts";

const GAMES = 2_000;
/** Covers all over a planet, in no order. */
function crowd(): Crowd {
  const places = new Float32Array(GAMES * 4);
  for (let k = 0; k < GAMES; k += 1) {
    const [up, lon] = [1 - (2 * k + 1) / GAMES, k * 2.399];
    const wide = Math.sqrt(1 - up * up);
    places.set([wide * Math.sin(lon), up, wide * Math.cos(lon), 0.02], k * 4);
  }
  return new Crowd({ places, games: { ids: new Uint32Array(GAMES) } } as unknown as Ground);
}
const space: Space = { wide: 1200, tall: 800, high: 2.4, lat: 0.1, lon: 0.7 };
const camera = () => Object.assign(new Camera(), { width: 1200, height: 800 });
/** How far each one will hang from the middle of what one sees. */
const away = (own: Crowd, index: number) => {
  const [x, y, z] = own.goalOf(index).point;
  return Math.acos(Math.min(1, x * Math.cos(0.1) * Math.sin(0.7) + y * Math.sin(0.1) + z * Math.cos(0.1) * Math.cos(0.7)));
};
/** The places are kept with fewer digits than that. */
const rounded = (all: number[]) => all.map((far) => Math.round(far * 1e4));
const found = Array.from({ length: 1_000 }, (_, k) => (k * 7) % GAMES);

test("the first of many hang together in front, the best in the middle", () => {
  const own = crowd();
  own.send(found, camera(), { ...space, front: 100 }, false);
  const far = found.map((index) => away(own, index));
  expect(Math.max(...far.slice(0, 100))).toBeLessThanOrEqual(Math.min(...far.slice(100)) + 1e-6);
  expect(rounded(far.slice(0, 100))).toEqual(rounded(far.slice(0, 100).toSorted((a, b) => a - b)));
  expect(new Set(found.map((index) => own.goalOf(index).point.join())).size, "Each has a place of its own").toBe(found.length);
});

test("without anybody in front the same covers hang in the same places as before", () => {
  const [one, other] = [crowd(), crowd()];
  one.send(found, camera(), space, false);
  other.send(found, camera(), { ...space, front: 0 }, false);
  expect(found.map((index) => one.goalOf(index))).toEqual(found.map((index) => other.goalOf(index)));
  expect(found.slice(0, 100).some((index) => away(one, index) > 2), "They are all over it").toBe(true);
});
