import { COLUMN, LOT } from "./columns.ts";
import { TOWER } from "./draw-lots.ts";
import { GROUPS_AT, WHEELS_AT, WIDE_COLUMNS } from "./look.ts";
import { clamp, type Play } from "./play.ts";
import { headOf, leastCell, SIGN } from "./sizes.ts";

/** How everything makes room for the signs in the sky above it. */
export interface Headroom {
  /** How large the covers of the groups and the narrow towers are, against those of a window that has room anyway. */
  covers: number;
  towers: number;
  /** How far the edge goes down before the groups and before their words, in pixels. */
  groups: number;
  wheels: number;
  /** How far the edge goes up again below moons, because smaller covers need less room there, in pixels. */
  moons: number;
  /** How long a column of words may be. */
  column: number;
}

/** Covers never get smaller than this for a sign, and columns never shorter: there are more of them instead, with words as large as before. */
const [COVERS, SHORT] = [0.85, 0.72];
/** So far the die keeps the words of a column away, and so much further the last one stands, or it would fade there. */
export const BY_DIE = 84;
const CLEAR = 12;
/** So much room the inner wheels and the die need below the edge. */
const RINGS = 337;
/** Over a sign and below it. */
const AIR = 1;
/** How high the covers stand above the edge, against how wide one is. The highest is a little more than its half, because it's turned. */
const [MIDDLE, ROWS] = [0.7, 1.4];
const LOTS = 1.5 * ROWS + MIDDLE;
const TOWERS = Math.max(...TOWER.map(({ y, w }) => y + w * (1 / 1.5 + MIDDLE)));

/** How much smaller covers get, and how far their edge goes down for what is still missing. */
function makes(lacks: number, high: number): { smaller: number; down: number } {
  const smaller = clamp(1 - lacks / high, COVERS, 1);
  return { smaller, down: Math.max(0, lacks - (1 - smaller) * high) };
}

/** What a window gives the signs. It depends on nothing else, so nothing changes its size while the wheel turns. Where even that isn't enough, everything stays as large as it would be without them. */
export function headroomOf({ wide, tall, isPhone, glass: { ratio } }: Pick<Play, "wide" | "tall" | "isPhone" | "glass">, { scale: s, high, isLow }: { scale: number; high: number; isLow: boolean }): Headroom {
  const room: Headroom = { covers: 1, towers: 1, groups: 0, wheels: 0, moons: 0, column: COLUMN * high };
  if (isPhone || isLow) return room;
  const needs = headOf(wide) + SIGN * leastCell(ratio) + 2 * AIR + 4;
  const lots = makes(needs + LOTS * LOT * WIDE_COLUMNS * s - GROUPS_AT * tall, LOTS * LOT * WIDE_COLUMNS * s);
  const column = lots.down === 0 ? room.column : Math.min(room.column, (tall - (BY_DIE + CLEAR) * s - GROUPS_AT * tall - lots.down) / (WIDE_COLUMNS * s));
  if (column >= SHORT * room.column) [room.covers, room.groups, room.moons, room.column] = [lots.smaller, lots.down, (1 - lots.smaller) * ROWS * LOT * WIDE_COLUMNS * s, column];
  const towers = makes(needs + 4 * (s - 1) + TOWERS * 128 * s - WHEELS_AT * tall, TOWERS * 128 * s);
  if (towers.down <= Math.max(0, tall * (1 - WHEELS_AT) - RINGS * s)) [room.towers, room.wheels] = [towers.smaller, towers.down];
  return room;
}
