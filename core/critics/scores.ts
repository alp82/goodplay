/** "8.4/10", "4 of 5" and "32 out of 40", but not a date and not "7/8/9". */
const OF_SCALE = /(?<![\d/.,])(\d+(?:[.,]\d+)?)\s*(?:\/|(?:out )?of)\s*(\d+(?:\.\d+)?)(?![\d/]|\.\d|\s*%)/g;
const PERCENT = /(?<![\d/.,])(\d+(?:[.,]\d+)?)\s*%/g;
/** A smaller scale is a list of stars that someone made up, or a fraction. */
const SMALLEST_SCALE = 4;

/**
 * Every score in what a magazine said, from 0 to 100. A number without its
 * scale could be anything, and "Recommended" is no number, so both are left out.
 */
export function readScores(text: string): number[] {
  const number = (digits: string) => Number(digits.replace(",", "."));
  const scores = [
    ...[...text.matchAll(OF_SCALE)].flatMap(([, value, scale]) => (Number(scale) >= SMALLEST_SCALE ? (100 * number(value!)) / Number(scale) : [])),
    ...[...text.matchAll(PERCENT)].map(([, value]) => number(value!)),
  ].filter((score) => score <= 100);
  return scores.length > 0 ? scores : text.split(/[,;]/).flatMap((part) => gradeIn(part) ?? []);
}

/** "B+", also with a platform beside it: "PSP: B+" or "B+ (Wii)". */
function gradeIn(text: string): number | undefined {
  const grade = text.replace(/\([^)]*\)/g, "").replace(/^[^:]*:/, "").trim().replace(/[−–]/, "-");
  return GRADES[grade];
}

/** What a grade is worth, from an A+ in steps down to an F. */
const GRADES: Readonly<Record<string, number>> = {
  "A+": 100, A: 95, "A-": 91, "B+": 87, B: 83, "B-": 78, "C+": 73, C: 68, "C-": 62, "D+": 56, D: 50, "D-": 43, F: 25,
};
