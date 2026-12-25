import { colorOf } from "./draw-words.ts";
import { OPEN, WALL, WHEELS } from "./groups.ts";
import type { Kind, Way } from "./hints.ts";
import type { Path } from "./light.ts";
import type { Moon } from "./moons/moon.ts";
import type { Color } from "./paint/looks.ts";
import type { Parts } from "./parts.ts";
import type { Point } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";
import type { Wheel } from "./wheel.ts";

/** What a movement does to the height that somebody is at: nearer above 0, and further below it. */
type Leans = (by: number) => void;

/** So far, in words, a hint leans an open word on a phone. From half a word on its neighbor would open. */
const LEANS = 0.42;

/** What a hand could do right now where somebody is, for the hints that show it. */
export function waysOf(parts: Parts, leans: Leans): Way[] {
  const { play, round, side, spin: { die }, sky, approach } = parts;
  const own = colorOf((sky.opened.list.at(-1)?.word ?? round.words[round.center]!).area);
  // Half light, because it has to shine on covers as well.
  const color: Color = [own[0] * 0.75 + 0.25, own[1] * 0.75 + 0.25, own[2] * 0.75 + 0.25];
  const waits = sky.waiting;
  if (waits) return [{ kind: "keep", isShort: true, isOnCovers: true, color, long: waits.r * 4, paths: [around(waits)], move: () => {} }];
  const nearer = sky.opened.isIn ? inMoon(parts, color) : side ? onPhone(parts, side, { color, leans }) : onPlanet(parts, { color, leans });
  const moons = sky.opened.hasHand || approach.zoom.to > OPEN ? [] : ofMoons(parts);
  // The die hops by itself. Where nothing may move, light lies under it.
  const under: Path = (t, out) => put(out, die.x + (t - 0.5) * die.r * 5, die.y + die.r * 1.25);
  return [...nearer, ...moons, { kind: "throw", color, long: 200, paths: play.calm ? [under] : [], move: (x) => (die.poke = x) }];
}

const put = (out: Point, x: number, y: number): void => void ([out.x, out.y] = [x, y]);
const around = ({ x, y, r }: Point & { r: number }): Path => (t, out) => put(out, x + Math.sin(t * 2 * Math.PI) * r * 1.16, y - Math.cos(t * 2 * Math.PI) * r * 1.16);
/** Along something round, so far above its edge, from so many pixels right of its top to as many left of it. */
const along = ({ spotAt, look: { r } }: { spotAt: (turn: number, high: number) => Point; look: { r: number } }, high: number, far: number): Path => (t, out) => {
  const { x, y } = spotAt(((1 - 2 * t) * far) / r, high);
  put(out, x, y);
};
const arcOf = (round: Round, high: number, far: number): Path => along({ spotAt: (turn, at) => round.spotAt(turn, at), look: round.look }, high, far);

/** A wheel goes on by so many pixels. */
function rolls(kind: Kind, wheel: Wheel, pixels: number): Pick<Way, "kind" | "move" | "take"> {
  const from = wheel.at;
  return {
    kind,
    move: (x) => wheel.put(from + (x * pixels) / wheel.rings[0]!.size),
    take() {
      wheel.fly(Math.round(wheel.at), performance.now());
      return true;
    },
  };
}
const acrossWall = ({ play: { wide, tall } }: Parts, s: number): Path => (t, out) => put(out, wide / 2 + (0.5 - t) * 720 * s, tall * 0.44 - Math.sin(Math.PI * t) * 16);

/** Light opens from a point to all sides, or closes towards it: two fingers, or the whole picture coming nearer. */
function opens({ play: { wide, tall, pointer } }: Parts, { x, y }: Point, by: 1 | -1): Path[] {
  if (!pointer) {
    const two = by > 0 ? (t: number) => 26 + 96 * t : (t: number) => 122 - 96 * t;
    return [-0.7, Math.PI - 0.7].map((turn): Path => (t, out) => put(out, x + Math.cos(turn) * two(t), y + Math.sin(turn) * two(t)));
  }
  return Array.from({ length: 14 }, (_, n): Path => {
    const turn = (n * 2.39996) % (2 * Math.PI);
    const [near, far] = [0.56 + 0.2 * ((n * 0.618) % 1), 1.02 + 0.22 * ((n * 0.382) % 1)];
    return (t, out) => {
      const at = by > 0 ? near + (far - near) * t : far - (far - near) * t;
      put(out, wide / 2 + (Math.cos(turn) * at * wide) / 2, tall / 2 + (Math.sin(turn) * at * tall) / 2);
    };
  });
}

function onPlanet(parts: Parts, { color, leans }: { color: Color; leans: Leans }): Way[] {
  const { play: { wide, tall }, round, walls, approach: { zoom } } = parts;
  const { z, s, r, y, word, lands, areas } = round.look;
  const base = { color, isOnCovers: true };
  // All of it stays in sight.
  const isWhole = z < 1.5;
  const lean = (at: Point): Way => {
    const by = zoom.to === WALL ? -1 : 1;
    return { ...base, kind: by > 0 ? "nearer" : "further", long: 640, paths: opens(parts, at, by), move: (x) => leans(x * (by < 0 ? -0.3 : isWhole ? 0.1 : 0.34)) };
  };
  if (zoom.to === WALL) return [
    { ...base, ...rolls("wall", walls.center.wheel, 130 * s), long: 560 * s, paths: [acrossWall(parts, s)] },
    { ...base, ...rolls("words", round.wheel, 118 * s), long: 480 * s, paths: [arcOf(round, -word.deep, 310 * s)] },
    lean({ x: wide / 2, y: tall * 0.42 }),
  ];
  if (z > 4.7) return [
    { ...base, ...rolls("words", round.wheel, 118 * s), long: 480 * s, paths: [arcOf(round, 0, 310 * s)] },
    { ...base, ...slips(round, 1), long: 460 * s, paths: [arcOf(round, -lands[0], -290 * s)] },
    { ...base, ...slips(round, 2), long: 460 * s, paths: [arcOf(round, -areas[0], 290 * s)] },
    lean({ x: wide / 2, y: round.edge.y - 90 * s }),
  ];
  const far = Math.min(330 * s, r * 0.62);
  return [
    { ...base, ...rolls("words", round.wheel, (isWhole ? 34 : 96) * s), long: far * 1.6, paths: [arcOf(round, isWhole ? 5 : 0, far)] },
    lean({ x: wide / 2, y: isWhole ? y - r * 0.5 : Math.min(round.edge.y + 190 * s, tall * 0.6) }),
  ];
}
/** One of the inner wheels has some play, so a small turn of it doesn't rush the whole planet past. The words come along by as much. */
function slips(round: Round, ring: 1 | 2): Pick<Way, "kind" | "move" | "take"> {
  const { wheel, slip, look: { s } } = round;
  const [words, own] = [wheel.rings[0]!, wheel.rings[ring]!];
  const [base, unit, by] = [wheel.at, own.of(wheel.at), ring === 1 ? -96 * s : 96 * s];
  return {
    kind: ring === 1 ? "lands" : "areas",
    move(x) {
      wheel.put(base + (x * by * 0.8) / words.size);
      slip[ring - 1] = x === 0 ? 0 : unit + (x * by) / own.size - own.of(wheel.at);
    },
    // The ring finds back to the shaft by itself.
    take: rolls("words", wheel, 0).take,
  };
}

/** The same for a thumb: along the covers at the right, so that no light crosses a word. */
function onPhone({ play: { wide }, round: { wheel }, walls, approach: { zoom } }: Parts, side: Side, { color, leans }: { color: Color; leans: Leans }): Way[] {
  const { scale: s, middleY, slide, look: { x, y, r } } = side;
  const base = { color, isOnCovers: true };
  const up = (at: number): Pick<Way, "long" | "paths"> => ({ long: 420 * s, paths: [(t, out) => put(out, at + Math.sin(Math.PI * t) * 10, middleY + (0.5 - t) * 330 * s)] });
  if (zoom.to === 0) return [
    // From far away the round itself shows that it turns, and that it can be pressed.
    { ...base, ...rolls("words", wheel, -46), isOnCovers: false, long: 380, paths: [(t, out) => put(out, x + Math.sin(-0.9 + 1.8 * t) * (r + 6), y - Math.cos(-0.9 + 1.8 * t) * (r + 6))] },
    { ...base, kind: "nearer", long: 300, paths: [-0.7, Math.PI - 0.7].map((turn): Path => (t, out) => put(out, x + Math.cos(turn) * (24 + 80 * t), y + Math.sin(turn) * (24 + 80 * t))), move: (e) => leans(0.3 * e) },
    { ...base, ...alongMarks(side) },
  ];
  const further: Way = { ...base, kind: "further", long: 420 * s, paths: [(t, out) => put(out, wide * (0.52 + 0.4 * t), middleY + 150 * s - Math.sin(Math.PI * t) * 12)], move: (e) => leans(-0.36 * e) };
  if (zoom.to === WALL) return [{ ...base, ...rolls("wall", walls.center.wheel, 120 * s), ...up(wide * 0.62) }, further];
  const marks = { ...base, ...alongMarks(side) };
  const turns: Way = zoom.to < WHEELS
    ? { ...base, kind: "words", ...up(wide * 0.62), move: (e) => (slide.pull = e * 0.26), take: () => (slide.taken(), true) }
    : { ...base, ...rolls("words", wheel, zoom.to < OPEN ? 110 * s : LEANS * wheel.rings[0]!.size), ...up(wide * (zoom.to < OPEN ? 0.76 : 0.68)) };
  return zoom.to < OPEN ? [marks, turns, further] : [turns, further];
}
/** Along the marks at the right edge, from the group that is there. The names come out, and what is behind them follows. */
function alongMarks({ marks, frame: { s, mid, wide }, focus: { g }, wheel }: Side): Pick<Way, "kind" | "long" | "paths" | "move" | "take"> {
  const [from, at] = [marks.yOf(g), wheel.at];
  const far = (from > mid ? -230 : 230) * s;
  // Whoever comes meanwhile finds what was there before the hint.
  const goesHome = () => {
    if (!marks.isOn) return true;
    marks.drop();
    wheel.fly(Math.round(at), performance.now());
    return true;
  };
  return {
    kind: "marks", long: Math.abs(far), paths: [(t, out) => put(out, wide - 25 * s, from + t * far)],
    move(x) {
      const now = performance.now();
      if (x > 0.03 && !marks.isOn) marks.take(from, now);
      if (x > 0.03) return marks.move(from + x * far, now);
      goesHome();
    },
    take: goesHome,
  };
}

function inMoon(parts: Parts, color: Color): Way[] {
  const { side, sky: { opened }, play: { wide } } = parts;
  const base = { color, isOnCovers: true };
  if (!side) return [{ ...base, ...rolls("wall", opened.wall.wheel, 130 * parts.round.look.s), long: 560 * parts.round.look.s, paths: [acrossWall(parts, parts.round.look.s)] }];
  const { scale: s, middleY } = side;
  return [{ ...base, ...rolls("wall", opened.wall.wheel, 120 * s), long: 420 * s, paths: [(t, out) => put(out, wide * 0.8 + Math.sin(Math.PI * t) * 10, middleY + (0.5 - t) * 330 * s)] }];
}

/** Two that could become one, and one of those that are one. */
function ofMoons({ sky: { moons } }: Parts): Way[] {
  const { here, merge } = moons;
  if (here.some(({ up }) => up < 0.99)) return [];
  const group = merge.groups[0]?.list.map(({ own }) => own);
  if (group) return [parting(moons, group.at(-1)!)];
  const [other, young] = here.slice(-2);
  return other && young && (moons.wall([other, young]).count ?? 0) > 0 ? [joining(moons, other, young)] : [];
}
/** Light goes from one to the other, and they lean towards each other. */
function joining({ merge }: Parts["sky"]["moons"], other: Moon, young: Moon): Way {
  const [from, to] = [{ ...young.seen }, { ...other.seen }];
  const [dx, dy] = [to.x - from.x, to.y - from.y];
  let hasLeant = false;
  return {
    kind: "join", color: colorOf(young.word.area), long: Math.hypot(dx, dy), isOnCovers: true,
    paths: [(t, out) => put(out, from.x + dx * t * 0.92, from.y + dy * t * 0.92 - Math.sin(Math.PI * t) * 26)],
    move(x) {
      if (x > 0.02 && !hasLeant) merge.tease(other, young);
      hasLeant ||= x > 0.02;
    },
  };
}
/** One is pulled at, and falls back. */
function parting({ merge }: Parts["sky"]["moons"], young: Moon): Way {
  const from = { x: young.x, y: young.y };
  const group = merge.body(young)?.group ?? { x: from.x - 1, y: from.y };
  const far = Math.hypot(from.x - group.x, from.y - group.y) || 1;
  const [ux, uy] = [(from.x - group.x) / far, (from.y - group.y) / far];
  const { r } = young.seen;
  const pull = 0.4 * young.r * Math.min(1, merge.tear * 1.2);
  let isHeld = false;
  const letGo = () => {
    if (isHeld) merge.release();
    isHeld = false;
  };
  return {
    kind: "part", color: colorOf(young.word.area), long: r * 1.6, isOnCovers: true,
    paths: [(t, out) => put(out, from.x + ux * (t * 1.6 - 0.2) * r, from.y + uy * (t * 1.6 - 0.2) * r)],
    move(x) {
      if (x <= 0.02) return letGo();
      if (!isHeld && !merge.held) {
        merge.grab(young, from);
        isHeld = true;
      }
      if (isHeld) merge.move({ x: from.x + ux * pull * x, y: from.y + uy * pull * x });
    },
    take() {
      letGo();
      return true;
    },
  };
}
