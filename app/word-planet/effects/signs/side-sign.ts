import { COLUMNS, WHEELS } from "../../groups.ts";
import type { Label, Sight } from "../../moments.ts";
import type { Point } from "../../play.ts";
import type { Moving } from "../moving.ts";
import type { Cast, Stand } from "./cast.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How large one of its pixels is. */
const CELL = 0.6;
/** It comes after so many milliseconds of rest, slower than so many pixels a second, and goes when the words run faster than the other number. */
const [WAITS, RESTS, RUNS] = [160, 40, 700];
/** So far around the die nothing else stands. */
const DIE = { x: 34, y: 58 };
/** Further below its name it would belong to a word. */
const BELOW = 92;

interface Box extends Point {
  w: number;
  h: number;
}

/** On a phone there is no free sky. One small sign stands where the words of its group leave room, goes along with them, and leaves before one of them comes below it. */
export class SideSign {
  readonly #cast: Cast;
  /** For how long nothing has moved. */
  #rested = 0;
  /** Beside whose name it stands, and how far below that. */
  #group = "";
  #off = 0;

  constructor(cast: Cast) {
    this.#cast = cast;
  }

  tick(sight: Sight, { goes, runs, drift, mayStand }: Moving): void {
    const { z, scale, since, group } = sight;
    const isLevel = mayStand && goes === 0 && (Math.abs(z - COLUMNS) < 0.08 || Math.abs(z - WHEELS) < 0.08);
    this.#rested = isLevel && Math.abs(runs) < RESTS * scale ? this.#rested + since : 0;
    this.#goesAlong(sight, drift);
    const [cast, name] = [this.#cast, sheetOf(group)];
    const { own } = cast;
    if (own) {
      if (isLevel && own.name === name && Math.abs(runs) < RUNS * scale && isRoom(sight, boxOf(own.name, own.stand), 0)) return;
      if (sight.calm) cast.clear();
      else cast.leaves({ haste: isLevel ? 1.5 : 3 });
    } else if (cast.all.length === 0 && this.#rested > WAITS && name) this.#comes(sight, name);
  }
  #comes(sight: Sight, name: string): void {
    const { group, calm, glass: { ratio } } = sight;
    const cell = Math.max(1, Math.round(CELL * ratio)) / ratio;
    const { w, h, x, y } = SHEETS[name]!;
    const spot = roomFor(sight, w * cell, h * cell);
    if (!spot) return;
    const stand = { x: spot.x + x * cell, y: spot.y + y * cell, cell };
    this.#cast.own = this.#cast.enters(name, stand, calm ? "stay" : "come");
    [this.#group, this.#off] = [group, stand.y - (nameOf(sight, group)?.y ?? 0)];
  }
  /** Before the groups a name goes at its own pace, and before the words all of them go together. */
  #goesAlong(sight: Sight, drift: number): void {
    const [first] = this.#cast.all;
    if (!first) return;
    const name = sight.z < (COLUMNS + WHEELS) / 2 ? nameOf(sight, this.#group) : null;
    for (const { stand } of this.#cast.all) stand.y = name ? name.y + this.#off : stand.y + drift;
  }
}

const nameOf = ({ labels }: Sight, group: string): Label | null => labels.find(({ what, text }) => what === "group" && text === group) ?? null;
const boxOf = (name: string, { x, y, cell }: Stand): Box => {
  const sheet = SHEETS[name]!;
  return { x: x - sheet.x * cell, y: y - sheet.y * cell, w: sheet.w * cell, h: sheet.h * cell };
};

/** Whether nothing that is read stands in that box, and all of it is on the ground. */
function isRoom(sight: Sight, { x, y, w, h }: Box, gap: number): boolean {
  const { tall, scale: s, die, labels, ground } = sight;
  if (x < 4 * s || y < sight.sky(x).to + gap || y + h > tall - 8 * s) return false;
  if (x < die.x + DIE.x * s && y + h > die.y - DIE.y * s) return false;
  const edge = (at: number) => ground.x + Math.sqrt(Math.max(0, ground.r ** 2 - (at - ground.y) ** 2));
  if (x + w > Math.min(edge(y), edge(y + h)) - 2 * s) return false;
  const high = ({ what, size }: Label) => (what === "word" ? size / 2 : size * 0.8);
  return !labels.some((label) => Math.abs(label.x - x - w / 2) < label.half + w / 2 + gap && Math.abs(label.y - y - h / 2) < high(label) + h / 2 + gap);
}
/** A free box for the group in the middle: beside its name, or else as near below it as its words leave room. */
function roomFor(sight: Sight, w: number, h: number): Point | null {
  const { scale: s, labels, group, tall } = sight;
  const own = nameOf(sight, group);
  if (!own) return null;
  const gap = 3.5 * s;
  const beside = own.x + own.half + 6 * s;
  for (const off of [0, 4, -4, 8, -8, 12]) {
    const y = own.y - h / 2 + off * s;
    if (isRoom(sight, { x: beside, y, w, h }, gap)) return { x: beside, y };
  }
  const next = labels.reduce((least, { what, y, size }) => (what === "group" && y > own.y + 4 ? Math.min(least, y - size * 0.8) : least), tall);
  const last = Math.min(next - h, own.y + BELOW * s);
  for (let y = own.y + own.size * 0.8; y < last; y += 3 * s) if (isRoom(sight, { x: 14 * s, y, w, h }, gap)) return { x: 14 * s, y };
  return null;
}
