import { colorOf } from "./draw-words.ts";
import { WHEELS } from "./groups.ts";
import type { Band, Color } from "./paint/looks.ts";
import { smooth } from "./play.ts";
import type { Round } from "./round.ts";

// What lies in the ground of the planet: its three wheels, the colors of its areas, and the lines between its groups.

/** The three wheels, as the painter wants them. */
export function bandsOf(round: Round, tint: Color): Band[] {
  const { look, wheel, pitch } = round;
  if (!round.hasWheels) return [];
  const { front, s, lands, areas } = look;
  const alpha = smooth(0.14, 0.52, round.v);
  const half = (lands[0] - 4) / 2;
  const part = (look.r - half) / look.r;
  const inner = (ring: 1 | 2, [from, to]: readonly [number, number], step: number, mark: number): Band => {
    const own = wheel.rings[ring]!;
    const at = own.of(wheel.at) + round.slip[ring - 1]!;
    const turned = round.radius(ring) * front;
    // The part that is at the top now.
    const { middle, long } = (ring === 1 ? round.landParts : round.areaParts)[round.partAt(ring, 0)]!;
    const all = round.round(ring);
    const rest = ((at % all) + all) % all;
    return {
      from, to, alpha, phase: turned - at * own.size, step: step * s, mark: mark * s, color: tint, hover: round.over === ring ? 1 : 0, blur: round.moves[ring - 1]!,
      part: [(middle - long / 2 - rest) * own.size + 3 + turned, (middle + long / 2 - rest) * own.size - 3 + turned],
    };
  };
  return [
    { from: 2, to: lands[0] - 4, alpha, phase: front * (look.r - half) - wheel.at * pitch * part, step: (pitch * part) / 20, mark: 9 * s, color: tint, hover: round.over === 0 ? 1 : 0, blur: round.moved },
    inner(1, lands, 11, 7),
    inner(2, areas, 7, 6),
  ];
}

/** Where each area begins on the ground, with its color. */
export function wedgesOf(round: Round): { turn: number; color: Color }[] {
  const { look, n } = round;
  const here = round.unit(round.wheel.at);
  const own = round.areas.flatMap(({ what, start, from }) => {
    const near = round.near(((1 - look.row) * n * start) / round.span + look.row * from - 0.5 - here);
    return [near - n, near, near + n].map((one) => ({ turn: (one * round.pitch) / look.r + look.front, color: colorOf(what) }));
  });
  // The one that begins furthest left lies under all others.
  return own.toSorted((a, b) => Math.abs(a.turn - look.front) - Math.abs(b.turn - look.front)).slice(0, 8);
}

/** The lines between groups, by how far each is turned from the front. */
export function linesOf(round: Round): number[] {
  const { look, n, play } = round;
  if (!round.hasWheels || look.z < 1.3 || look.z > WHEELS - 0.1) return [];
  const here = round.unit(round.wheel.at);
  return round.blocks
    .map(({ start, land }) => (round.near(((1 - look.row) * n * start) / round.span + look.row * land.from - 0.5 - here) * round.pitch) / look.r)
    .filter((turn) => Math.abs(turn) < 1.2 && Math.abs(Math.sin(turn)) * look.r < play.wide / 2 + 200);
}
/** How strong they are: they come with the columns, and go before the wheels do. */
export const lineStrength = ({ u, v }: Round): number => smooth(0.3, 0.6, u) * (1 - smooth(0, 0.35, v));
