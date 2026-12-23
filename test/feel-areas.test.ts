import { expect, test } from "vitest";
import { AREA, AREAS, areaOf } from "../app/feel/areas.ts";
import { WORDS } from "../app/feel/words.ts";

test("every word that says how a game feels has an area", () => {
  const practical = new Set([...WORDS.values()].filter(({ key }) => areaOf(key) === null).map(({ group }) => group));
  expect([...practical].toSorted()).toEqual(["any", "asks", "good_for", "shape.length", "shape.sitting", "warnings"]);
});

test("a trait can belong somewhere else than its group, and a choice goes with its trait", () => {
  expect(areaOf("fight.guns")).toBe("action");
  expect(areaOf("fight.armies")).toBe("brains");
  expect(areaOf("world.places.ship")).toBe("world");
  expect(areaOf("shape.runs")).toBe("action");
  expect(areaOf("shape.length.over_80h")).toBeNull();
  expect(areaOf("any.ships")).toBe("world");
  expect(areaOf("any.love")).toBe("story");
  expect(areaOf("nothing.known")).toBeNull();
});

/** Critics, players, somebody's own taste, and what puts them off. */
const TAKEN = ["#8db8ff", "#ffb43f", "#ff8fd8", "#ff7d8a"];
const NIGHT = "#17111f";
/** How the two common kinds of color blindness see, after Machado, Oliveira and Fernandes 2009. */
const SEEN_BY = {
  "most people": [[1, 0, 0], [0, 1, 0], [0, 0, 1]],
  "somebody without red": [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  "somebody without green": [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
};

test.each([
  ["most people", 12],
  ["somebody without red", 7],
  ["somebody without green", 7],
] as const)("%s can tell the colors apart, also from those that are taken", (who, least) => {
  const colors = [...AREAS.map((area) => AREA[area].color), ...TAKEN].map((hex) => lab(SEEN_BY[who].map((row) => clamp(sum(row, light(hex))))));
  for (let one = 0; one < AREAS.length; one++) {
    for (let other = one + 1; other < colors.length; other++) {
      const apart = 100 * Math.hypot(...colors[one]!.map((part, index) => part - colors[other]![index]!));
      expect(apart, `${AREAS[one]} and ${AREAS[other] ?? TAKEN[other - AREAS.length]}`).toBeGreaterThanOrEqual(least);
    }
  }
});

test.each(AREAS)("%s can be read on the dark wall", (area) => {
  const [text, wall] = [brightness(AREA[area].color), brightness(NIGHT)];
  expect((text + 0.05) / (wall + 0.05)).toBeGreaterThanOrEqual(4.5);
});

function light(hex: string): number[] {
  return [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255).map((part) => (part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4));
}

const clamp = (part: number) => Math.min(1, Math.max(0, part));
const sum = (row: number[], parts: number[]) => row.reduce((all, share, index) => all + share * parts[index]!, 0);
const brightness = (hex: string) => sum([0.2126, 0.7152, 0.0722], light(hex));

/** OKLab: the same distance looks equally far everywhere. */
function lab(parts: number[]): number[] {
  const cones = [[0.4122214708, 0.5363325363, 0.0514459929], [0.2119034982, 0.6806995451, 0.1073969566], [0.0883024619, 0.2817188376, 0.6299787005]].map((row) => Math.cbrt(sum(row, parts)));
  return [[0.2104542553, 0.793617785, -0.0040720468], [1.9779984951, -2.428592205, 0.4505937099], [0.0259040371, 0.7827717662, -0.808675766]].map((row) => sum(row, cones));
}
