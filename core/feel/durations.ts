/** How long one sitting is, or how long the whole game takes. */
export interface Duration {
  minutes: number;
  /** Null when the words don't say. */
  what: "sitting" | "whole" | null;
  /** The words that said it, to be taken out of the text. */
  words: string;
}

const NUMBERS = new Map(Object.entries({
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12,
  fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, ninety: 90, hundred: 100, "half an": 0.5, "half a": 0.5, "a couple of": 2, "a few": 3,
}));
const NUMBER = String.raw`\d+(?:[.,]\d+)?|half an?|a couple of|a few|${[...NUMBERS.keys()].filter((word) => !word.includes(" ")).join("|")}`;
const TIME = new RegExp(
  String.raw`(?:\b(?:for|in|under|within|about|around|only|just|less than|up to|at most|max|maximum)\s+)*\b(?:(?:${NUMBER})\s*(?:-|to|or)\s*)?(${NUMBER})[\s-]*(minutes?|mins?|hours?|hrs?|h)\b(?:\s+(?:or less|at most|long|to (?:finish|beat|complete)|sessions?|rounds?|bursts?))*`,
  "i",
);
const WHOLE = /finish|beat|complete|long|under|within|less than|\bin\b/i;
const SITTING = /session|round|burst|\bfor\b/i;
/** Nobody sits down for longer than this and calls it one sitting. */
const LONGEST_SITTING = 180;

/** Finds "ten minutes", "half an hour" or "under 10 hours" in a text. Of a range the longer one counts. */
export function findDuration(text: string): Duration | null {
  const match = TIME.exec(text);
  if (!match) return null;
  const [words, number, unit] = match as unknown as [string, string, string];
  const amount = NUMBERS.get(number.toLowerCase()) ?? Number(number.replace(",", "."));
  const minutes = /^h/i.test(unit) ? amount * 60 : amount;
  if (!(minutes > 0)) return null;
  const what = minutes > LONGEST_SITTING ? "whole" : minutes < 60 || SITTING.test(words) ? "sitting" : WHOLE.test(words) ? "whole" : null;
  return { minutes, what, words };
}

const SITTINGS: [under: number, address: string][] = [
  [16, "any.short_sessions"], [31, "shape.sitting.m15_30"], [61, "shape.sitting.m30_60"], [121, "shape.sitting.h1_2"], [Infinity, "shape.sitting.over_2h"],
];
const LENGTHS: [under: number, address: string][] = [
  [121, "shape.length.under_2h"], [301, "any.short_game"], [601, "any.weekend_game"], [1201, "shape.length.h10_20"],
  [2401, "shape.length.h20_40"], [4801, "shape.length.h40_80"], [Infinity, "shape.length.over_80h"],
];

/** Where the list has it, the more likely meaning first. */
export function addressesFor({ minutes, what }: Duration): string[] {
  const at = (steps: [number, string][]) => steps.find(([under]) => minutes < under)![1];
  return [...(what === "whole" ? [] : [at(SITTINGS)]), ...(what === "sitting" ? [] : [at(LENGTHS)])];
}
