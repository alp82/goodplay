/** Where things stand in the head of a game's page, in pixels of the window. Heights count from the upper edge of the cover. */
export interface Head {
  /** The window. */
  wide: number;
  cover: { left: number; width: number; height: number };
  /** Where the words beside the cover begin, how far to the right they reach, and how far down the name stands. */
  words: { left: number; reach: number; name: number };
  isPhone: boolean;
}

/** How much of the row is seen at some places. */
type Stop = [at: number, much: number];

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (from: number, to: number, at: number) => {
  const t = clamp((at - from) / (to - from));
  return t * t * (3 - 2 * t);
};

/** How bright the neighbours are while nobody does anything, and at most under a hand. */
const [BREATH, BRIGHT] = [0.2, 0.86];
/** From the cover outwards. Close to it something fades quickly, and far away slowly. */
const OUT = [0, 16, 32, 48, 64, 82, 100, 120, 145, 175, 215, 265, 330, 410, 500, 610, 740, 890, 1070, 1280, 1530, 1830, 2200];

const line = (stops: Stop[], way: string) => `linear-gradient(${way}, ${stops.map(([at, much]) => `rgb(0 0 0 / ${much.toFixed(3)}) ${at.toFixed(1)}px`).join(", ")})`;
const across = ({ wide, cover: { left, width } }: Head, much: (x: number, away: number) => number): string => {
  const right = left + width;
  const xs = [...OUT.map((far) => left - far).filter((x) => x > -60).toReversed(), ...OUT.map((far) => right + far).filter((x) => x < wide + 120)];
  const stops = xs.map((x): Stop => [x, much(x, Math.max(0, left - x, x - right))]);
  // The cover itself hangs there.
  return line([...stops, [left + 1.5, 0] as Stop, [right - 1.5, 0] as Stop].toSorted((a, b) => a[0] - b[0]), "90deg");
};
const heights = ({ cover: { height }, words: { name } }: Head): number[] =>
  [...new Set([0, 6, 12, 20, 28, ...[0.06, 0.12, 0.18, 0.24, 0.4, 0.55, 0.7, 0.78, 0.86, 0.93, 1].map((part) => height * part), height - 4, ...[-100, -76, -52, -28, -4, 24, 48, 72, 92].map((by) => name + by)])].filter((y) => y >= 0 && y <= height).toSorted((a, b) => a - b);

/** While nobody does anything the row is a breath beside the cover, and gone before the words begin. */
export function breathOf(head: Head): string {
  const { wide, cover: { left, width, height }, words, isPhone } = head;
  const right = left + width;
  const ends = (x: number) => (isPhone ? (x > right ? wide - right : Math.max(left * 1.3, 22)) : x > right ? Math.min(width * 0.4, Math.max(width * 0.2, words.left - right + 28)) : width * 0.4);
  const much = (x: number, away: number) => BREATH * (1 - smooth(isPhone ? width * 0.1 : width * 0.12, ends(x), away));
  // The small words below the name begin right at its edge.
  const low = (y: number) => smooth(0, height * 0.24, y) * (1 - smooth(height * 0.7, height - 4, y)) * (isPhone ? 1 : mix(1, 0.5, smooth(words.name - 24, words.name + 92, y)));
  return `${across(head, much)}, ${line(heights(head).map((y) => [y, low(y)]), "180deg")}`;
}

/** Where words stand beside the cover, from left to right. */
function writtenOn({ wide, words: { left: from, reach } }: Head): string {
  const ends = Math.max(160, wide * 0.1);
  const written = (x: number) => smooth(from - 64, from - 8, x) * (1 - smooth(reach + 14, reach + ends, x));
  const xs = [-64, -50, -36, -22, -8].map((by) => from + by).concat([0, 0.25, 0.5, 0.75, 1].map((part) => reach + mix(14, ends, part)));
  return line(xs.map((x) => [x, written(x)]), "90deg");
}
/** At both ends it fades, and below the name it is as strong as it gets. */
const rises = (height: number, y: number) => smooth(0, 28, y) * (1 - smooth(height * 0.76, height, y));

/** Where words stand each lit cover hangs on a dark one. It takes as much light away from the page's own picture as the lit one brings, so the words are as easy to read as before. */
export function darkOf(head: Head): string {
  const { cover: { height }, words: { name } } = head;
  return `${writtenOn(head)}, ${line(heights(head).map((y) => [y, UNDER * rises(height, y) * smooth(name - 100, name - 24, y)]), "180deg")}`;
}
const UNDER = 0.62;

/**
 * Under a hand it is bright up to the edges of the window. Where words stand it is as dark as the page's own picture
 * is there: that was measured with white covers, so words can be read above every other one too.
 */
export function lightOf(head: Head): string {
  const { wide, cover: { left, width, height }, words: { name } } = head;
  const much = (x: number) => BRIGHT * smooth(-wide * 0.03, wide * 0.12, x < left ? x : wide) * (1 - smooth(wide * 0.78, wide * 1.01, x > left + width ? x : 0));
  const dark = (y: number) => (y < name ? 0.66 * smooth(name - 100, name - 4, y) : mix(0.66, 0.9, smooth(name - 4, name + 88, y)));
  const ys = heights(head);
  return [across(head, much), line(ys.map((y) => [y, rises(height, y)]), "180deg"), "linear-gradient(#000, #000)", writtenOn(head), line(ys.map((y) => [y, dark(y)]), "180deg")].join(", ");
}
