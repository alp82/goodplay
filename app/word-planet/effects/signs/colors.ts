import type { Place } from "../../groups.ts";
import type { Color } from "../../paint/looks.ts";

/** The two colors with which the pixels of an area are drawn. They are deeper than that of its words, which has to be read on the night. */
export const INKS: Record<Place, readonly [first: Color, second: Color]> = {
  action: [[1, 0.935, 0.136], [1, 0.34, 0.14]],
  mood: [[0.74, 0.28, 1], [1, 0.42, 0.62]],
  brains: [[0.18, 1, 0.94], [1, 0.84, 0.3]],
  building: [[1, 0.695, 0.495], [0.22, 0.62, 0.74]],
  story: [[0.37, 0.47, 1], [1, 0.3, 0.32]],
  world: [[0.127, 1, 0.34], [0.2, 0.66, 1]],
  good: [[1, 1, 1], [1, 0.56, 0.4]],
};
