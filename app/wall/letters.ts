/**
 * Game names come in every script. How much room one takes, where it may
 * break and which language it is in decide how it is set.
 */

/**
 * How wide letters are, next to the average letter of all names in the
 * catalog. Measured in Mona Sans. The first class that fits counts.
 */
const WIDTHS: [RegExp, number][] = [
  // Marks above another letter, and signs that are never seen.
  [/[\p{M}\p{Cf}]/u, 0],
  [/[ \u00a0]/, 0.42],
  [/[iljI1.,:;'’!|]/, 0.54],
  [/[ftrJ()[\]\-–"]/, 0.8],
  [/[mwMW@%&—]/, 1.8],
  [/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff01-\uff60\p{Extended_Pictographic}]/u, 2],
  [/[\p{Lu}]/u, 1.45],
  [/./su, 1.15],
];
export const SPACE = 0.42;

/** The room a text takes, counted in average letters. */
export function room(text: string): number {
  let sum = 0;
  for (const letter of text) sum += WIDTHS.find(([letters]) => letters.test(letter))![1];
  return sum;
}

/** Words in these scripts have no spaces between them, so a line may end after most letters. */
const WITHOUT_SPACES = "\\p{Script=Han}\\p{Script=Hiragana}\\p{Script=Katakana}\\p{Script=Thai}\\p{Script=Lao}\\p{Script=Khmer}\\p{Script=Myanmar}\\u3000-\\u303f\\uff01-\\uff60\\u30fb-\\u30fc";
const PIECES = new RegExp(`( *)([${WITHOUT_SPACES}]\\p{M}*|[^ ${WITHOUT_SPACES}]+)`, "gu");

/** What stays together on a line, and whether a space stands before it. */
export function pieces(text: string): { text: string; spaced: boolean }[] {
  return [...text.matchAll(PIECES)].map(([, space, piece]) => ({ text: piece!, spaced: space !== "" }));
}

/** Room for the longest piece that must not break. */
export function longestPiece(text: string): number {
  return Math.max(0, ...pieces(text).map((piece) => room(piece.text)));
}

/**
 * The language, where the letters leave no doubt. It lets a screen reader
 * pronounce the name, and the browser choose the right shapes and breaks.
 * Chinese letters alone could be Japanese too, and Cyrillic is many languages.
 */
export function languageOf(name: string): "ja" | "ko" | undefined {
  if (/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(name)) return "ja";
  if (/\p{Script=Hangul}/u.test(name)) return "ko";
}

/** Whether it has letters that the typeface doesn't have. They stand higher than Latin ones. */
export function hasOtherLetters(text: string): boolean {
  return /[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(text);
}
