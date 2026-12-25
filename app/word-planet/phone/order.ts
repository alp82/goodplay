/** How the games of a word stand. The best ones are in the row that one begins at, the next ones in the row below it, then above it, and so on. Rows count from there: 1 is the next one below. */
export const rowOf = (nth: number): number => (nth % 2 === 1 ? (nth + 1) / 2 : 0 - nth / 2);
export const rankOf = (row: number): number => (row <= 0 ? -2 * row : 2 * row - 1);

/** Beside an open word two games stand in a row, and three on its wall. So that none goes past another one on the way, these two stay beside each other, and a third one comes to each row. `rows` are so many as an open word has. */
export interface Rows {
  /** So many rows of the wall begin with two that stood there before. */
  readonly kept: number;
  /** Which game stands there. */
  gameAt(row: number, column: number): number;
  /** And where a game stands. */
  placeOf(game: number): { row: number; column: number };
}
export function rowsFor(rows: number, count: number): Rows {
  const kept = Math.min(rows, Math.ceil(count / 3));
  return {
    kept,
    gameAt(row, column) {
      const nth = rankOf(row);
      if (nth >= kept) return nth * 3 + column;
      return column < 2 ? nth * 2 + column : kept * 2 + nth;
    },
    placeOf(game) {
      if (game < kept * 2) return { row: rowOf(Math.floor(game / 2)), column: game % 2 };
      if (game < kept * 3) return { row: rowOf(game - kept * 2), column: 2 };
      return { row: rowOf(Math.floor(game / 3)), column: game % 3 };
    },
  };
}
