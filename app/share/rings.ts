const H = 630, W = 1200, CY = 340;
export interface Seat { x: number; y: number; turn: number; w: number; h: number; off: number; col: number }
/** How much of a cover lies on the picture, from 0 to 1. */
export function seen({ x, y, turn, w, h }: Seat): number {
  let inside = 0;
  for (let i = 0; i < 24; i += 1) for (let j = 0; j < 32; j += 1) {
    const [lx, ly] = [((i + 0.5) / 24 - 0.5) * w, ((j + 0.5) / 32 - 0.5) * h];
    const [px, py] = [x + lx * Math.cos(turn) - ly * Math.sin(turn), y + lx * Math.sin(turn) + ly * Math.cos(turn)];
    if (px >= 0 && px <= W && py >= 0 && py <= H) inside += 1;
  }
  return inside / 768;
}
/** Covers on rings around a middle on the left. One of each ring stands at three o'clock: together they are the row. */
export interface Rings { start: number; r: number; covers: number[]; gap: number; least?: number }
export function ringed({ start, r, covers, gap, least = 0.2 }: Rings): Seat[] {
  const seats: Seat[] = [];
  let from = start;
  for (const [col, w] of covers.entries()) {
    const own = gap * (w / covers[0]!);
    const [h, far] = [Math.round((w * 4) / 3), r + from - start + w / 2];
    for (let off = -9; off <= 9; off += 1) {
      const turn = (off * (h + own)) / far;
      if (Math.abs(turn) < 1.3) seats.push({ x: start - r + Math.cos(turn) * far, y: CY + Math.sin(turn) * far, turn, w, h, off, col });
    }
    from += w + own;
  }
  // A corner that only just looks in would be taken for a mistake.
  const near = ({ off, x, y, col }: Seat) => (off === 0 ? col - 999 : Math.hypot(x - start, (y - CY) * 1.6));
  return seats.filter((seat) => seen(seat) > least).toSorted((a, b) => near(a) - near(b));
}
const rings = (first: number) => Array.from({ length: 12 }, (_, at) => 2 * Math.round((first * 0.74 ** at) / 2)).filter((w) => w > 34);
/** Beside a game, a word and a long word. In none of the three does the edge of the picture cut a cover by only a little. */
export const PLACES: Rings[] = ([[438, 204, 26], [588, 198, 30], [787, 146, 26]] as const).map(([start, first, gap]) => ({ start, r: 900, covers: rings(first), gap }));
