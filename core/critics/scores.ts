export interface Score {
  /** From 0 to 100. */
  value: number;
  /** As the magazine wrote it, without its scale: "8.4" or "B+". */
  amount: string;
  /** "/10" or "%", and nothing for a grade. */
  scale: string;
}

/** "8.4/10", "4 of 5" and "32 out of 40", but not a date and not "7/8/9". */
const OF_SCALE = /(?<![\d/.,])(\d+(?:[.,]\d+)?)\s*(?:\/|(?:out )?of)\s*(\d+(?:\.\d+)?)(?![\d/]|\.\d|\s*%)/g;
const PERCENT = /(?<![\d/.,])(\d+(?:[.,]\d+)?)\s*%/g;
/** A smaller scale is a list of stars that someone made up, or a fraction. */
const SMALLEST_SCALE = 4;

/**
 * Every score in what a magazine said. A number without its scale could be
 * anything, and "Recommended" is no number, so both are left out.
 */
export function readScores(text: string): Score[] {
  return text.split(/;|(?<!\d),|,(?!\d)/).flatMap(scoresIn);
}

function scoresIn(part: string): Score[] {
  // A range has no single score. Don't take just its upper end.
  const text = part.replace(/\b\d+(?:[.,]\d+)?\s*[-–—−]\s*\d+(?:[.,]\d+)?\s*(?:%|(?:\/|(?:out )?of)\s*\d+(?:\.\d+)?)/gi, "");
  const numbers = [
    ...[...text.matchAll(OF_SCALE)].map(([, amount = "", scale]) => scoreOf(amount, Number(scale), `/${Number(scale)}`)),
    ...[...text.matchAll(PERCENT)].map(([, amount = ""]) => scoreOf(amount, 100, "%")),
  ].filter(({ value, scale }) => value <= 100 && (scale === "%" || Number(scale.slice(1)) >= SMALLEST_SCALE));
  if (numbers.length > 0) return numbers;
  const grade = gradeIn(part);
  return grade ? [grade] : [];
}

function scoreOf(written: string, most: number, scale: string): Score {
  const amount = written.replace(",", ".");
  return { value: (100 * Number(amount)) / most, amount, scale };
}

/** "B+", also with a platform beside it: "PSP: B+" or "B+ (Wii)". */
function gradeIn(text: string): Score | undefined {
  const amount = text.replace(/\([^)]*\)/g, "").replace(/^[^:]*:/, "").trim().replace(/[-–]$/, "−");
  const value = GRADES.get(amount);
  return value === undefined ? undefined : { value, amount, scale: "" };
}

/**
 * What a grade is worth: the number that other magazines give to games that
 * are liked as much. Those with grades use more of their scale than those with
 * numbers, so the steps below a C are large.
 */
const GRADES = new Map(Object.entries({
  "A+": 100, A: 94, "A−": 90, "B+": 86, B: 80, "B−": 75, "C+": 69, C: 60, "C−": 56, "D+": 48, D: 38, "D−": 30, F: 20,
}));

/** All scores of one magazine in one: "8/10", or "7–9/10" when its people or the versions of a game got different ones. */
export function inShort(scores: Score[]): string {
  const [first] = scores as [Score];
  const alike = scores.filter(({ scale }) => scale === first.scale).toSorted((a, b) => a.value - b.value);
  const [lowest, highest] = [alike[0]!, alike.at(-1)!];
  if (first.scale === "" || lowest.value === highest.value) return `${first.amount}${first.scale}`;
  return `${lowest.amount}–${highest.amount}${first.scale}`;
}
