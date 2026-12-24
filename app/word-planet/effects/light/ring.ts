import type { Moment, MoonSeen, Shared, Sight } from "../../moments.ts";
import type { Point } from "../../play.ts";
import { clamp, smooth } from "../../play.ts";
import type { Word } from "../../words.ts";
import { INKS } from "../colors.ts";
import type { Lines } from "./lines.ts";

/** For so long the ring runs until it closes, and is seen after that. What comes apart takes as long as the last one. Seconds. */
const [CLOSES, FADES, OPENS] = [1.05, 1.5, 0.8];
/** So many are seen at once at most. */
const MOST = 3;

/** Two moons that have met or parted: the one at the left comes first. */
interface Tie {
  a: Word;
  b: Word;
  t: number;
  isApart: boolean;
}
type Round = Pick<Shared, "x" | "y" | "r" | "bend">;
/** Slow at both ends. */
const eased = (t: number): number => smooth(0, 1, t);

/** Light runs around the seam of two moons that become one, from its upper end down both sides, until the ring is closed. Apart each of them takes its half along. */
export class Rings {
  readonly #ties: Tie[] = [];
  /** What was heard since the last picture. */
  readonly #heard: Extract<Moment, { what: "joined" | "parted" }>[] = [];

  hear(moment: Moment): void {
    if (moment.what === "joined" || moment.what === "parted") this.#heard.push(moment);
  }
  tick({ moons, inMoon, since }: Sight): void {
    for (const { at, what } of this.#heard) {
      const pair = nearest(moons, at);
      if (pair && inMoon === 0) this.#ties.push({ a: pair[0].word, b: pair[1].word, t: 0, isApart: what === "parted" });
    }
    this.#heard.length = 0;
    if (this.#ties.length > MOST) this.#ties.shift();
    const seconds = Math.min(0.05, since / 1000);
    for (const tie of this.#ties) tie.t += seconds;
  }
  put(lines: Lines, sight: Sight): void {
    for (let k = this.#ties.length - 1; k >= 0; k -= 1) if (!this.#draws(lines, this.#ties[k]!, sight)) this.#ties.splice(k, 1);
  }
  /** False when it is over. Whoever pulls them apart again takes the light along. */
  #draws(lines: Lines, { a, b, t, isApart }: Tie, { moons, shared, inMoon }: Sight): boolean {
    const [one, two] = [moons.find(({ word }) => word === a), moons.find(({ word }) => word === b)];
    if (!one || !two || inMoon > 0.02 || t > (isApart ? OPENS : CLOSES + FADES)) return false;
    const turn = Math.atan2(two.y - one.y, two.x - one.x);
    if (isApart) {
      opens(lines, one, turn, t / OPENS);
      opens(lines, two, turn + Math.PI, t / OPENS);
      return true;
    }
    const world = shared.find((own) => own.moons.includes(one) && own.moons.includes(two));
    if (!world) return false;
    // Among several the seam lies between these two.
    const core = world.moons.length === 2 ? world : { ...world, x: (one.x + two.x) / 2, y: (one.y + two.y) / 2 };
    if (core.r < 3) return true;
    closes(lines, core, { from: turn - Math.PI / 2, way: 1, word: b, t });
    closes(lines, core, { from: turn - Math.PI / 2, way: -1, word: a, t });
    return true;
  }
}

/** The two moons that lie nearest to where something happened, the one at the left first. */
export function nearest(moons: readonly MoonSeen[], at: Point): [MoonSeen, MoonSeen] | null {
  const away = ({ x, y, r }: MoonSeen) => Math.abs(Math.hypot(x - at.x, y - at.y) - r);
  const [one, two] = moons.toSorted((p, q) => away(p) - away(q));
  if (!one || !two) return null;
  return one.x <= two.x ? [one, two] : [two, one];
}
/** One half of the ring runs down on its side. Its front is bright, and runs out softly until both have met. */
function closes(lines: Lines, core: Round, { from, way, word, t }: { from: number; way: 1 | -1; word: Word; t: number }): void {
  const [runs, there] = [Math.PI * Math.max(0.02, eased(t / CLOSES)), t / CLOSES];
  const much = smooth(0, 0.12, t) * (1 - eased((t - CLOSES) / FADES));
  const [met, calm] = [1 - smooth(0.9, 1.05, there), 1 - smooth(0.9, 1.25, there)];
  lines.put({
    path: (u) => edgeOf(core, from + way * (u * 0.5 + 0.5) * runs, 0.6),
    strong: (u) => {
      const along = u * 0.5 + 0.5;
      return (0.62 + 0.8 * along ** 5 * calm) * much * (1 - smooth(0.93, 1, along) * met);
    },
    color: INKS[word.area][0], thick: 1.5,
  });
}
/** What a moon takes along draws together where the other one was, and is gone. */
function opens(lines: Lines, moon: MoonSeen, turn: number, u: number): void {
  const long = 1.15 * (1 - eased(u)) + 0.02;
  const much = 0.75 * smooth(0.12, 0.4, u) * clamp(1 - u, 0, 1) ** 1.1;
  lines.put({ path: (v) => edgeOf(moon, turn + v * long, -0.8), strong: (v) => much * Math.cos((v * Math.PI) / 2) ** 1.5, color: INKS[moon.word.area][0], thick: 0.9 });
}
/** Where the edge of something round is that is squeezed, for an angle as it is seen. */
export function edgeOf({ x, y, r, bend: [across, along] }: Round, turn: number, more: number): Point {
  const [c, s] = [Math.cos(turn) * (r + more), Math.sin(turn) * (r + more)];
  const [a, b, d] = [1 - across, -along, 1 + across];
  const all = a * d - b * b;
  return { x: x + (d * c - b * s) / all, y: y + (a * s - b * c) / all };
}
