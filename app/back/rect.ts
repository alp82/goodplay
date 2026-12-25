/** A cover in the window. It is always as high as 4/3 of its width. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  /** As an angle. The covers on a tower lean. */
  turn: number;
}
/** Out of a style, as "0.05rad". */
export const readTurn = (rotate: string): number => Number.parseFloat(rotate) || 0;
