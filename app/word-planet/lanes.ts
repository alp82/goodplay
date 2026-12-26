import { landOn } from "./columns.ts";
import type { Lane } from "./paint/looks.ts";
import type { Parts } from "./parts.ts";
import { clamp, type Point } from "./play.ts";
import type { Round } from "./round.ts";
import type { Side } from "./side.ts";

/** How long the light of a lane takes to come and to go, in milliseconds. It goes slower, so that it seems to run after the pointer. */
const [COMES, GOES] = [90, 190];
/** A lit cover gets a little more light, and more of it the darker it lies there. What is white already stays as it is. */
const [LIFTS, FULL, NEARER] = [0.32, 1.16, 0.3];
/** How much the edge of a lit cover shines. */
const RIM = 0.6;
/** From far away covers hide most of the ground, so what is left of it between them shines this much more. */
const BETWEEN = 1.6;
/** So many lanes can lie on the ground at once: the one that is meant, and those behind the pointer that still go out. */
const MOST = 4;
/** So much of that light all lanes get when a hint means all of them. */
const WHOLE = 0.4;
const TURN = 2 * Math.PI;
/** So high above the edge the covers of a group stand before the columns, for a window of the size that they were drawn for. */
const STAND = 200;

/** Where a group or an area begins on the ground, in units of the round: between the columns, and later between the names on the wheels. */
const begins = ({ look: { row }, n, span }: Pick<Round, "look" | "n" | "span">, start: number, from: number): number => ((1 - row) * n * start) / span + row * from - 0.5;
/** Where each area begins, also on the rounds before and after. */
export function wedgesOn(round: Round): { area: number; turn: number }[] {
  const { areas, look: { r, front }, n, pitch } = round;
  const here = round.unit(round.wheel.at);
  return areas.flatMap(({ start, from }, area) => {
    const near = round.near(begins(round, start, from) - here);
    return [near - n, near, near + n].map((one) => ({ area, turn: (one * pitch) / r + front }));
  });
}

/** The groups as lanes that run to the edge of the planet. The one that somebody points at, or that the keys are on, has a little more light. Nothing else ever gets darker for that. */
export class Lanes {
  readonly #lights: Float32Array;
  /** The one that a pointer lies on from far away and before the columns, or -1. */
  over = -1;
  /** Those that have light, where they lie on the ground. */
  lit: Lane[] = [];
  constructor(many: number) {
    this.#lights = new Float32Array(many);
  }
  /** Once in every picture. */
  tick(since: number, aimOf: (land: number) => number): void {
    for (const [land, before] of this.#lights.entries()) {
      const aim = aimOf(land);
      const next = before + (aim - before) * (1 - Math.exp(-since / (aim > before ? COMES : GOES)));
      this.#lights[land] = aim === 0 && next < 0.004 ? 0 : next;
    }
  }
  /** How far a lane is lit, from 0 to 1. */
  of(land: number): number {
    return this.#lights[land]!;
  }
  /** How far the light falls on something on the planet, by its angle from the top and half of how wide it is there. What lies half in a lane gets half of it. */
  at(turn: number, half: number): number {
    let lit = 0;
    for (const lane of this.lit) {
      const past = turn - lane.turn - TURN * Math.round((turn - lane.turn - lane.wide / 2) / TURN);
      const within = Math.min(past + half, lane.wide) - Math.max(past - half, 0);
      lit += lane.lit * clamp((1.5 * within) / Math.min(2 * half, lane.wide) - 0.2, 0, 1);
    }
    return Math.min(1, lit);
  }
  /** The lit ones on the ground, by where each begins and how wide it is, as angles. Lanes beside each other that are lit alike are one, so that a whole area is. */
  lies(round: Ground): void {
    const { blocks, look: { r, front }, n, pitch } = round;
    const here = round.unit(round.wheel.at);
    const all: Lane[] = [];
    let last: Lane | null = null;
    for (const [index, block] of blocks.entries()) {
      const lit = this.of(index);
      const isOn = lit > 0.004;
      const next = blocks[index + 1];
      const wide = (((next ? begins(round, next.start, next.land.from) : n - 0.5) - begins(round, block.start, block.land.from)) * pitch) / r;
      if (isOn && last && Math.abs(last.lit - lit) < 0.02) last.wide += wide;
      else if (isOn) all.push((last = { turn: (round.near(begins(round, block.start, block.land.from) - here) * pitch) / r + front, wide, lit }));
      if (!isOn) last = null;
    }
    // One that is out of sight would come round to the other side.
    this.lit = all.filter(({ turn, wide }) => turn < Math.PI + front && turn + wide > -Math.PI + front).toSorted((a, b) => b.lit - a.lit).slice(0, MOST);
  }
}
/** The light on a cover that has this much without it, and the one at its edge. */
export const litBy = (lit: number, light: number): { light: number; glow: number } => ({ light: light + lit * (LIFTS + NEARER * Math.max(0, FULL - light)), glow: lit * RIM });
/** How strong the lanes are on the ground from this height. */
export const onGround = ({ lanes, u, v }: Round): Lane[] => lanes.lit.map((lane) => ({ ...lane, lit: lane.lit * (1 - v) * (1 + BETWEEN * (1 - u)) }));
type Ground = Pick<Round, "blocks" | "look" | "n" | "span" | "pitch" | "wheel" | "unit" | "near">;

/** How much light a lane gets, from 0 to 1. Somebody means it with the keys, its area or itself, or with a pointer. A hint lights the one in the middle as well, and all of them a little where all of them turn at once. */
function lightOf({ litArea, litLand, lanes, areas, blocks, look, landAt, center, play }: Round): (land: number) => number {
  const area = areas[litArea]?.what;
  const own = litLand >= 0 ? litLand : lanes.over;
  const isMeant = (land: number) => (area ? blocks[land]!.land.area === area : land === own);
  const hint = play.hints.of("words");
  const shown = (land: number) => (look.z < 0.05 || play.isPhone ? WHOLE : Number(land === landAt[center]));
  return (land) => (isMeant(land) ? 1 : hint > 0 ? hint * shown(land) : 0);
}
/** Whose covers lie there on the whole planet, or -1. */
function columnAt(round: Round, at: Point): number {
  const { look: { r }, n, pitch, span } = round;
  const { turn, under } = round.polar(at);
  return under < -4 ? -1 : landOn(round, ((round.unit(round.wheel.at) + (turn * r) / pitch + 0.5) / n) * span, under / r);
}
/** The group whose lane lies there, or -1. Before the columns its covers above the edge belong to it, too. */
function laneAt(round: Round, side: Side | null, at: Point): number {
  if (round.look.z < 0.05) return side ? side.whole.columnAt(at) : columnAt(round, at);
  const below = round.under(at);
  if (below?.what === "word") return round.landAt[below.k]!;
  if (below) return below.what === "land" ? below.land : -1;
  const { turn, under } = round.polar(at);
  return round.hasWheels && round.u === 1 && under < 0 && under > -STAND * round.look.s ? round.landUnder(turn) : -1;
}
/** The group that is named in the middle of the whole planet: that of the lit lane. A thumb that turns the wheel of a phone from beside it brings the one that is lit among the marks. */
function namedBy({ litArea, litLand, lanes, landAt, center }: Round, isTurned: boolean): number {
  return litArea >= 0 || litLand >= 0 || (isTurned && lanes.over < 0) ? landAt[center]! : lanes.over;
}
/** Once in every picture: `pointer` is where somebody points at the planet, and `held` where they turn it, or null. The whole planet has light where a finger holds it, too. On the way between two levels the lane that was meant stays so. */
export function lightLanes({ round, side, spin: { die }, sky }: Pick<Parts, "round" | "side" | "spin" | "sky">, { pointer, held }: { pointer: Point | null; held: { at: Point } | null }, since: number): void {
  const { look, u, v } = round;
  const holds = look.z < 0.05 ? held : null;
  const at = holds?.at ?? pointer;
  if (!at || sky.isMeant || sky.opened.is || die.isOver) round.lanes.over = -1;
  else if (look.z < 0.05 || (u === 1 && v < 0.02)) round.lanes.over = laneAt(round, side, at);
  round.lanes.tick(since, lightOf(round));
  round.named.tick(namedBy(round, holds !== null && side !== null), since);
  if (round.hasWheels) round.lanes.lies(round);
}
