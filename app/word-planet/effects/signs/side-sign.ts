import { COLUMNS, WHEELS } from "../../groups.ts";
import type { Label, Sight } from "../../moments.ts";
import type { Point } from "../../play.ts";
import type { Moving } from "../moving.ts";
import type { Actor, Cast, Stand } from "./cast.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How large one of its pixels is, and where one of the screen is larger than that there is no sign. */
const [CELL, LARGEST] = [0.5, 0.75];
/** It comes after so many milliseconds of rest, slower than so many pixels a second. */
const [WAITS, RESTS] = [160, 40];
/** So much room it needs around it to come, in pixels. While it stands it needs none. */
const GAP = 3.5;
/** So far around the die nothing else stands. */
const DIE = { x: 34, y: 58 };
/** So much of its box has something of it, and covers further down than so much of the window are far from it. */
const [FULL, TOP] = [0.92, 0.4];

interface Box extends Point {
  w: number;
  h: number;
}

/** On a phone there is no free sky. One small sign stands beside the name of its group, if there is room up to the covers, and goes along with it. Where a word comes below it nobody sees it, and it plays on until there is room again. Only another group's sign begins anew. */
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
    const isLevel = mayStand && goes === 0 && [COLUMNS, WHEELS].some((level) => Math.abs(z - level) < 0.08);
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
    const cell = Math.max(1, Math.floor(CELL * ratio * 2) / 2) / ratio;
    if (cell > LARGEST) return null;
    const { w, h, x, y } = SHEETS[name]!;
    const spot = roomFor(sight, w * cell, h * cell);
    if (!spot) return null;
    const stand = { x: spot.x + x * cell, y: spot.y + y * cell, cell };
    [this.#group, this.#off, this.#isAstray] = [group, stand.y - (nameOf(sight, group)?.y ?? 0), false];
    return stand;
  }
  /** The name of a group stays at the top while its words go past, so the sign goes with the name, and with the words only where that isn't in sight. */
  #goesAlong(sight: Sight, drift: number): void {
    const [first] = this.#cast.all;
    if (!first) return;
    const name = nameOf(sight, this.#group);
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
  // All covers at the top count, so that it doesn't come and go with each that passes.
  if (sight.covers.some((cover) => cover.y < tall * TOP && cover.x - cover.w / 2 < x + w * FULL + gap / 2)) return false;
  const high = ({ what, size }: Label) => (what === "word" ? size / 2 : size * 0.8);
  return !labels.some((label) => Math.abs(label.x - x - w / 2) < label.half + w / 2 + gap && Math.abs(label.y - y - h / 2) < high(label) + h / 2 + gap);
}
/** A free box beside the name of the group in the middle. */
function roomFor(sight: Sight, w: number, h: number): Point | null {
  const { scale: s, group } = sight;
  const own = nameOf(sight, group);
  if (!own) return null;
  const x = own.x + own.half + 6 * s;
  const y = [0, 4, -4, 8, -8, 12].map((off) => own.y - h / 2 + off * s).find((top) => isRoom(sight, { x, y: top, w, h }, GAP * s));
  return y === undefined ? null : { x, y };
}
