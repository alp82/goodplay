import { describe, expect, test } from "vitest";
import { Camera } from "../app/planet/camera.ts";
import { middleOf, type Room, wholeFrom } from "../app/planet/motion.ts";
import { aroundOf, belowWhole, DIE, orbit } from "../app/word-planet/look.ts";
import type { Places } from "../app/word-planet/places.ts";
import { clamp } from "../app/word-planet/play.ts";

/** Windows with the pixels that the header, the line and the list take of them. */
const WINDOWS: [width: number, height: number, top: number, bottom: number][] = [
  [2450, 1950, 100, 226], [1920, 1080, 93, 196], [1300, 900, 86, 198], [1440, 700, 87, 196], [820, 1180, 86, 196], [844, 390, 86, 196], [390, 844, 74, 254], [390, 664, 74, 234], [360, 640, 74, 234],
];

describe.each(WINDOWS)("a window of %i by %i", (width, height, top, bottom) => {
  test("has all of the planet of games between its header and its line, as large as it fits", () => {
    const room: Room = { top, right: 0, bottom, name: 0 };
    const camera = new Camera();
    Object.assign(camera, { width, height, ...middleOf(width, height, room) });
    camera.view = { lat: 0, lon: 0, high: wholeFrom({ width, height }, room) };
    const [x, y] = [width * (0.5 + camera.aside), height * (0.5 + camera.down)];
    expect(y - camera.edge).toBeGreaterThanOrEqual(top);
    expect(y + camera.edge).toBeLessThanOrEqual(height - bottom);
    expect(x - camera.edge).toBeGreaterThanOrEqual(0);
    expect(camera.edge * 2).toBeGreaterThan(Math.min(width, height - top - bottom) * 0.9);
  });

  test("has all of the planet of words there, with the names around it", () => {
    const [isPhone, tall] = [width < 700, height - bottom];
    const s = clamp(Math.min(width / 1650, tall / 800), 0.6, 1.6);
    const { r, top: above } = orbit({ play: { wide: width, tall, isPhone }, scale: s } as Places);
    const names = isPhone ? 30 : 53 * aroundOf(r, s);
    expect(above - names).toBeGreaterThanOrEqual(top - 1);
    expect(above + 2 * r + names).toBeLessThanOrEqual(tall);
    expect(r + names).toBeLessThanOrEqual(width / 2);
  });
});

describe.each(WINDOWS.filter(([width]) => width < 700))("a phone of %i by %i", (width, height, top, bottom) => {
  test.each([0, 0.5, 1])("has the die and the eye below the planet of words and above the line, on no cover, and with moons (%d) as well", (crown) => {
    const [tall, s] = [height - bottom, width / 390];
    const places = { play: { wide: width, tall, isPhone: true }, scale: s } as Places;
    const { r, top: above } = orbit(places, crown);
    const [y, half] = [belowWhole(places, crown), DIE * s];
    expect(y - half).toBeGreaterThan(above + 2 * r + 30 * s);
    expect(y + half).toBeLessThan(tall);
    expect(above - 30).toBeGreaterThanOrEqual(top - 1);
  });
});
