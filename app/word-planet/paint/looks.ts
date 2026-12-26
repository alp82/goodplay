// What can be put on the glass, and how it looks.

export type Color = readonly [number, number, number];
export interface CoverLook {
  turn?: number;
  alpha?: number;
  light?: number;
  glow?: number;
  shadow?: number;
  /** How much night lies before it, 0 to 1. */
  air?: number;
  /** How far it moved along its own line in this picture, in pixels. */
  blur?: number;
  /** Of words that give a story away: which of them (`secrets.ts`), or 0. Such a cover stays closed until somebody opens it. */
  secret?: number;
  /** The number of the word on which it stands. When the line leaves other games it goes with that to its new place (`travel.ts`). */
  word?: number;
}
export interface WordLook {
  turn?: number;
  alpha?: number;
  color?: Color;
  align?: "left" | "center" | "right";
  /** 1 / radius of the arc on which it stands: above a world with its middle below it is positive. */
  bend?: number;
  blur?: number;
  /** A dark light behind it, 0 to 1, so that it can be read on covers. */
  halo?: number;
  /** 0 the quiet cut, 1 the loud one. By itself it goes with the size. */
  loud?: number;
  /** Only its outline, in lengths of the size: 0.03 is a thin one. */
  hollow?: number;
}
export interface ShapeLook {
  turn?: number;
  alpha?: number;
  color?: Color;
  /** How round its corners are, and over how many pixels its edge runs out. */
  round?: number;
  soft?: number;
  /** What is left of it at its lower end, 1 for all. */
  foot?: number;
}

/** One turning band of a world: from where to where below its edge, and its marks. */
export interface Band {
  from: number;
  to: number;
  alpha: number;
  /** How far its marks have turned, in pixels along its middle. */
  phase: number;
  step: number;
  mark: number;
  /** The part that is at the top, in pixels along its middle. */
  part?: [number, number];
  color: readonly [number, number, number];
  /** How far it moved in this picture, in pixels: fast marks run together. */
  blur?: number;
  /** From 0 to 1, a pointer lies on it. */
  hover: number;
}
/** A part of the ground that has more light: where it begins and how wide it is, as angles from the top, and how much. */
export interface Lane {
  turn: number;
  wide: number;
  lit: number;
}
export interface World {
  x: number; y: number; r: number;
  tint: readonly [number, number, number];
  alpha: number;
  /** How strong the line at its edge is, how far its light reaches into the ground, and how much it glows at the edge. */
  edge?: number; reach?: number; glow?: number;
  bands: Band[];
  /** Where its middle begins, below the edge. */
  hub?: number;
  /** The colors of its ground, each from a turn onwards, and how strong they are. */
  wedges?: { turn: number; color: Color }[]; soil?: number;
  /** Up to four. */
  lanes?: Lane[];
  pointer: { x: number; y: number } | null;
}

/** A round world of covers, seen from the front. */
export interface Ball {
  x: number; y: number; r: number;
  /** Seen only inside these circles, and only outside those. */
  within?: Disc[]; without?: Disc[];
  /** How round its light makes it, 0 to 1. */
  round?: number;
  /** A dark ground under its covers, 0 to 1. */
  ground?: number;
}
export type Disc = readonly [x: number, y: number, r: number];
export interface Moon {
  x: number; y: number; r: number;
  tint: Color;
  alpha: number;
  /** Under its covers or before them. */
  front: boolean | "line";
  hover?: number;
}
