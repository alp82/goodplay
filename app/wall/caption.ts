import type { CoverSize } from "./cover-size.ts";
import type { Screen, WallLayout } from "./layout.ts";
import { pieces, room, SPACE } from "./letters.ts";

/** On a phone every row is as high as its words, so nobody has to guess there. */
type EqualRows = Exclude<Screen, "phone">;

/** So far a page reaches in a window that has more room than it needs: these pixels, and a part of the window. The same as `--reach` in the styles. */
export const REACH = { least: 640, part: 0.45 };
const reachIn = (window: number) => REACH.least + REACH.part * window;
/** The walls of each kind of screen, from the narrowest on. */
const WALL_WIDTHS: Record<EqualRows, number[]> = { desk: [1110, reachIn(1440), reachIn(1920), reachIn(2560)], tablet: [625, 800, 1095] };
const GAP: Record<EqualRows, number> = { desk: 14, tablet: 12 };

/** The average letter is about half as wide as the type is high, and wider when it is bold. */
const [LETTER, BOLD_LETTER] = [0.52, 0.54];
/** The same as `--most-lines` and `--most-lines-small` in the styles. */
const [MOST_LINES, MOST_LINES_SMALL] = [3, 4];
/** Names from this length on are set smaller or narrower, see `data-long` in the styles. */
const LONG_NAME = 26;
export const isLong = (name: string) => room(name) > LONG_NAME;
const [NARROWER, SMALLER] = [0.79, 0.84];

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
  const narrower = !large && isLong(name) ? NARROWER : 1;
  const letters = width / (type * LETTER * narrower);
  return {
    // The browser balances the name and its year over all their lines. With one line less, the name itself would lose its end.
    lines: Math.min(MOST_LINES_SMALL, wrap(`${name} 2000`, letters)),
    height: (lines: number) => 28 + lines * line + (note ? 2 + Math.min(noteLines, wrap(note, width / (12 * LETTER))) * 14 : 0),
  };
}

/** The words of a bigger cover stand beside its ring. Both follow the width of the cover. */
function largeCaption(width: number, { name, note }: CaptionGame, noteLines: number): number {
  const [ring, type, gap, top] =
    width >= 420 ? [112, 28, 20, 18] : width >= 310 ? [84, 22, 16, 14] : width >= 255 ? [72, 19, 14, 13] : width >= 200 ? [56, 16, 12, 12] : [48, 15, 9, 11];
  const words = width - ring - gap;
  const long = isLong(name) ? SMALLER : 1;
  const lines = Math.min(MOST_LINES, wrap(`${name} 2000`, words / (type * long * BOLD_LETTER)));
  const sides = words < SIDES * 13 * BOLD_LETTER ? 40 : 24;
  return top + Math.max(ring, lines * type * long * 1.2 + sides + (note ? 3 + Math.min(noteLines, wrap(note, words / (13 * LETTER))) * 17 : 0));
}

/**
 * How high the strip for words below a cover has to be. All rows of a wall are
 * equally high, so this must be known before the browser lays out a word. It
 * is an estimate on the safe side. The numbers mirror `.caption` in the styles.
 * `narrowest` is for a wall that gets narrower than others on such a screen.
 */
export function captionStrip(
  games: CaptionGame[],
  screen: EqualRows,
  { columns, places }: WallLayout,
  noteLines: number,
  narrowest = WALL_WIDTHS[screen][0]!,
): { height: number; lines: number } {
  let height = 0;
  let lines = 1;
  for (const wall of [narrowest, ...WALL_WIDTHS[screen].slice(1)]) {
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
  for (const piece of pieces(text)) {
    const width = room(piece.text);
    const needed = used === 0 ? width : used + (piece.spaced ? SPACE : 0) + width;
    if (needed <= letters) {
      used = needed;
      continue;
    }
    // Not even a line of its own is long enough for some, so those break anywhere.
    const parts = Math.ceil(width / letters);
    lines += used === 0 ? parts - 1 : parts;
    used = width - (parts - 1) * letters;
  }
  return lines;
}
