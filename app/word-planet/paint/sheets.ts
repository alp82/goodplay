/** How the two smaller sizes of covers lie on their sheets. The planet of all games hands them out in exactly these sizes. */
interface Sheet {
  /** The size that the server knows it by. */
  tier: 1 | 2;
  wide: number;
  tall: number;
  cols: number;
  rows: number;
  /** So many covers have room on one sheet. */
  each: number;
}
export const SIDE = 2048;
const sheet = (tier: 1 | 2, wide: number, tall: number): Sheet => {
  const [cols, rows] = [Math.floor(SIDE / wide), Math.floor(SIDE / tall)];
  return { tier, wide, tall, cols, rows, each: cols * rows };
};
export const SMALL = sheet(1, 60, 80);
export const MIDDLE = sheet(2, 132, 176);
