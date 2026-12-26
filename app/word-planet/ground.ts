import { colorOf } from "./draw-words.ts";
import { WHEELS } from "./groups.ts";
import { onGround } from "./lanes.ts";
import type { Band, Color } from "./paint/looks.ts";
import { clamp, type Point, smooth } from "./play.ts";
import type { Round } from "./round.ts";

// What lies in the ground of the planet: its three wheels, the colors of its areas, and the lines between its groups.

/** The three wheels, as the painter wants them. */
function bandsOf(round: Round, tint: Color): Band[] {
  const { look, wheel, pitch, play } = round;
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
      from, to, alpha, phase: turned - at * own.size, step: step * s, mark: mark * s, color: tint, hover: round.over === ring ? 1 : play.hints.of(ring === 1 ? "lands" : "areas"), blur: round.moves[ring - 1]!,
      part: [(middle - long / 2 - rest) * own.size + 3 + turned, (middle + long / 2 - rest) * own.size - 3 + turned],
    };
  };
  return [
    { from: 2, to: lands[0] - 4, alpha, phase: front * (look.r - half) - wheel.at * pitch * part, step: (pitch * part) / 20, mark: 9 * s, color: tint, hover: round.over === 0 ? 1 : play.hints.of("words"), blur: round.moved },
    inner(1, lands, 11, 7),
    inner(2, areas, 7, 6),
  ];
}

/** Where each area begins on the ground, with its color. The painter takes eight of them. */
function wedgesOf(round: Round): { turn: number; color: Color }[] {
  const { look: { front }, areas, play } = round;
  // The one that begins furthest left lies under all others.
  const wedges = play.travel.wedges(round.wedges().map(({ area, turn }) => ({ what: areas[area]!.what, turn })));
  return wedges.toSorted((a, b) => Math.abs(a.turn - front) - Math.abs(b.turn - front)).slice(0, 8).map(({ what, turn }) => ({ turn, color: colorOf(what) }));
}

/** The lines between groups, by how far each is turned from the front. */
function linesOf(round: Round): number[] {
  const { look, n, play } = round;
  if (!round.hasWheels || look.z < 1.3 || look.z > WHEELS - 0.1) return [];
  const here = round.unit(round.wheel.at);
  return round.blocks
    .map(({ start, land }) => (round.near(((1 - look.row) * n * start) / round.span + look.row * land.from - 0.5 - here) * round.pitch) / look.r)
    .filter((turn) => Math.abs(turn) < 1.2 && Math.abs(Math.sin(turn)) * look.r < play.wide / 2 + 200);
}
/** How strong they are: they come with the columns, and go before the wheels do. */
const lineStrength = ({ u, v, play: { travel } }: Round): number => (travel.isOn ? travel.t : 1) * smooth(0.3, 0.6, u) * (1 - smooth(0, 0.35, v));

/** The planet itself, without what stands on it. */
export function drawWorld(round: Round, tint: Color, pointer: Point | null): void {
  const { look, play: { glass } } = round;
  glass.world({ x: look.x, y: look.y, r: look.r, tint, alpha: 1, edge: glass.rim, reach: look.s * clamp(look.r / 900, 0.4, 1), bands: bandsOf(round, tint), pointer, wedges: wedgesOf(round), soil: 1 - smooth(4.6, 6.2, look.z), lanes: round.hasWheels ? onGround(round) : [] });
  const deep = 600 * look.s * Math.min(1, look.long / look.s / 20000);
  const seen = lineStrength(round);
  if (seen < 0.01) return;
  for (const turn of linesOf(round)) {
    const { x, y, turn: all } = round.spotAt(turn, -deep / 2);
    glass.shape(x, y, 1.2, deep, { turn: all, alpha: 0.2 * seen, color: [0.85, 0.75, 1], foot: 0 });
  }
}
