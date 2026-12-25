import { COLUMNS, WHEELS } from "../../groups.ts";
import type { Label, Sight } from "../../moments.ts";
import type { Point } from "../../play.ts";
import type { Moving } from "../moving.ts";
import type { Actor, Cast, Stand } from "./cast.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How large one of its pixels is. */
const CELL = 0.6;
/** It comes after so many milliseconds of rest, slower than so many pixels a second. */
const [WAITS, RESTS] = [160, 40];
/** So much room it needs around it to come, in pixels. While it stands it needs none. */
const GAP = 3.5;
/** So far around the die nothing else stands. */
const DIE = { x: 34, y: 58 };
/** Further below its name it would belong to a word. */
const BELOW = 92;

interface Box extends Point {
  w: number;
  h: number;
}

/** On a phone there is no free sky. One small sign stands where the words of its group leave room, and goes along with them. Where one of them comes below it nobody sees it, and it plays on until there is room again. Only another group's sign begins anew. */
export class SideSign {
  readonly #cast: Cast;
  /** For how long nothing has moved. */
  #rested = 0;
  /** Beside whose name it stands, and how far below that. */
  #group = "";
  #off = 0;
  /** Somebody came nearer or went further, so the words don't lie around it any more as they did. */
  #isAstray = false;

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
    if (own && own.name === name) return this.#stays(sight, own, isLevel);
    if (sight.calm) cast.clear();
    else cast.leaves({ haste: isLevel ? 1.5 : 3 });
    if (cast.all.length > 0 || this.#rested <= WAITS || !name) return;
    const stand = this.#standFor(sight, name);
    if (stand) cast.own = cast.enters(name, stand, sight.calm ? "stay" : "come");
  }
  /** Its group is still the one in the middle. */
  #stays(sight: Sight, { name, stand, isShown }: Actor, isLevel: boolean): void {
    if (!isLevel) this.#isAstray = true;
    if (!this.#isAstray && isRoom(sight, boxOf(name, stand), isShown ? 0 : GAP * sight.scale)) return this.#cast.shows(stand);
    this.#cast.hides();
    if (!this.#cast.isHidden || this.#rested <= WAITS) return;
    const next = this.#standFor(sight, name);
    if (next) this.#cast.shows(next);
  }
  #standFor(sight: Sight, name: string): Stand | null {
    const { group, glass: { ratio } } = sight;
    const cell = Math.max(1, Math.round(CELL * ratio)) / ratio;
    const { w, h, x, y } = SHEETS[name]!;
    const spot = roomFor(sight, w * cell, h * cell);
    if (!spot) return null;
    const stand = { x: spot.x + x * cell, y: spot.y + y * cell, cell };
    [this.#group, this.#off, this.#isAstray] = [group, stand.y - (nameOf(sight, group)?.y ?? 0), false];
    return stand;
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
  const gap = GAP * s;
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
