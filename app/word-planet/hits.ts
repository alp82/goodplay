import type { Hit, Point } from "./play.ts";

/** So near to a cover is still on it, in pixels. */
const NEAR = 7;

/** The cover that lies on top there. The last ones lie on top. */
export function hitAt(hits: Hit[], { x, y }: Point): Hit | null {
  let [best, least]: [Hit | null, number] = [null, NEAR];
  for (let k = hits.length - 1; k >= 0; k -= 1) {
    const one = hits[k]!;
    const [dx, dy] = [x - one.x, y - one.y];
    if (Math.abs(dx) + Math.abs(dy) > one.w * 1.3 + 12) continue;
    const [c, s] = [Math.cos(one.turn ?? 0), Math.sin(one.turn ?? 0)];
    const away = Math.max(Math.abs(dx * c + dy * s) - one.w / 2, Math.abs(dy * c - dx * s) - one.w / 1.5);
    if (away <= 0) return one;
    if (away < least) [best, least] = [one, away];
  }
  return best;
}

/** Where the cover hangs that is drawn there. The same game can hang more than once. */
export function placeOf(raised: Hit, hits: Hit[]): Hit | null {
  const away = ({ x, y }: Hit) => Math.hypot(x - raised.x, y - raised.y);
  return hits.filter(({ game }) => game === raised.game).reduce<Hit | null>((best, one) => (best && away(best) <= away(one) ? best : one), null);
}
