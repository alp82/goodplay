import type { CoverSize } from "./cover-size.ts";
import type { Screen, WallLayout } from "./layout.ts";

/** On a phone every row is as high as its words, so nobody has to guess there. */
type EqualRows = Exclude<Screen, "phone">;

/** The walls of each kind of screen, as narrow and as wide as they get. */
const WALL_WIDTHS: Record<EqualRows, number[]> = { desk: [1110, 1376, 1500], tablet: [625, 800, 1095] };
const GAP: Record<EqualRows, number> = { desk: 14, tablet: 12 };

/** A letter is about half as wide as the type is high, and wider when it is bold. */
const [LETTER, BOLD_LETTER] = [0.53, 0.56];
const MOST_LINES = 3;
/** Names from this length on are set smaller or narrower, see `data-long` in the styles. */
export const LONG_NAME = 26;
const [NARROWER, SMALLER] = [0.86, 0.84];

export interface CaptionGame {
  name: string;
  size: CoverSize;
  note: string | null;
}

/** "Critics 89 Players 90", which goes on two lines when there is no room for it. */
const SIDES = 21;

/** The words of a small cover have its whole width. */
function smallCaption(width: number, { name, note }: CaptionGame, noteLines: number) {
  const large = width >= 140;
  const [type, line] = large ? [15, 17] : [13, 15];
  const narrower = !large && name.length > LONG_NAME ? NARROWER : 1;
  const letters = width / (type * LETTER * narrower);
  const withYear = wrap(`${name} 2000`, letters);
  return {
    // The year may go where a name is long. A part of the name must not, such as the 2 at its end.
    lines: withYear < MOST_LINES ? withYear : Math.min(MOST_LINES, Math.max(2, wrap(name, letters * 0.93))),
    height: (lines: number) => 28 + lines * line + (note ? 2 + Math.min(noteLines, wrap(note, width / (12 * LETTER))) * 14 : 0),
  };
}

/** The words of a bigger cover stand beside its ring. Both follow the width of the cover. */
function largeCaption(width: number, { name, note }: CaptionGame, noteLines: number): number {
  const [ring, type, gap, top] =
    width >= 420 ? [112, 28, 20, 18] : width >= 310 ? [84, 22, 16, 14] : width >= 255 ? [72, 19, 14, 13] : width >= 200 ? [56, 16, 12, 12] : [48, 15, 9, 11];
  const words = width - ring - gap;
  const long = name.length > LONG_NAME ? SMALLER : 1;
  const lines = Math.min(MOST_LINES, wrap(`${name} 2000`, words / (type * long * BOLD_LETTER)));
  const sides = words < SIDES * 13 * BOLD_LETTER ? 40 : 24;
  return top + Math.max(ring, lines * type * long * 1.2 + sides + (note ? 3 + Math.min(noteLines, wrap(note, words / (13 * LETTER))) * 17 : 0));
}

/**
 * How high the strip for words below a cover has to be. All rows of a wall are
 * equally high, so this must be known before the browser lays out a word. It
 * is an estimate on the safe side. The numbers mirror `.caption` in the styles.
 */
export function captionStrip(
  games: CaptionGame[],
  screen: EqualRows,
  { columns, places }: WallLayout,
  noteLines: number,
): { height: number; lines: number } {
  let height = 0;
  let lines = 1;
  for (const wall of WALL_WIDTHS[screen]) {
    const cell = (wall - (columns - 1) * GAP[screen]) / columns;
    const small = games.map((game, index) => {
      const { span } = places[index]!;
      return { game, span, width: span * cell + (span - 1) * GAP[screen] };
    });
    const linesHere = Math.max(1, ...small.filter(({ game }) => game.size === 1).map(({ game, width }) => smallCaption(width, game, noteLines).lines));
    lines = Math.max(lines, linesHere);
    for (const { game, span, width } of small) {
      const needed = game.size === 1 ? smallCaption(width, game, noteLines).height(linesHere) : largeCaption(width, game, noteLines);
      // A cover of three rows gets three strips. The gaps inside it are 3:4 too, which takes a third of each from the words.
      height = Math.max(height, (needed + ((span - 1) * GAP[screen]) / 3) / span);
    }
  }
  return { height: Math.ceil(height), lines };
}

/** Holds a number to the word before it, as in "Portal 2" and "The Elder Scrolls VI: Sentinel". */
export function withItsNumber(name: string): string {
  return name.replace(/ (?=(?:\d{1,2}|[IVX]{1,4})(?:[:,]? |[:,]?$))/g, "\u00a0");
}

/** The same, and a word with a hyphen stays whole too, as in "Counter-Strike". Large letters have no room for that. */
export function heldTogether(name: string): string {
  return withItsNumber(name).replace(/(?<=\p{L})-(?=\p{L})/gu, "-\u2060");
}

/** How many lines a text needs, when this many letters fit on one. */
export function wrap(text: string, letters: number): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const needed = used === 0 ? word.length : used + 1 + word.length;
    if (needed <= letters) {
      used = needed;
      continue;
    }
    const pieces = Math.ceil(word.length / letters);
    lines += used === 0 ? pieces - 1 : pieces;
    used = word.length - (pieces - 1) * Math.floor(letters);
  }
  return lines;
}
