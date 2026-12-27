import { COLUMNS, WHEELS } from "../../groups.ts";
import type { Label, Sight } from "../../moments.ts";
import type { Point } from "../../play.ts";
import type { Moving } from "../moving.ts";
import { type Actor, type Cast, LIGHT, type Stand } from "./cast.ts";
import { SHEETS, sheetOf } from "./sheets.ts";

/** How large one of its pixels is, and where one of the screen is larger than that there is no sign. */
const [CELL, LARGEST] = [0.5, 0.75];
/** It comes after so many milliseconds of rest, slower than so many pixels a second. */
const [WAITS, RESTS] = [160, 40];
/** So much room it needs around it to come, in pixels, and less towards a word. While it stands it needs none. */
const [GAP, TO_WORD] = [3.5, 1];
/** Somebody can read a word from here on. The ones that leave below the name of the group are darker. */
const READ = 0.2;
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
  /** Something came below it, or somebody came nearer or went further. It looks for a new place once all rests, so that it doesn't flicker with each word that passes. */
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
    if (!isLevel || !isRoom(sight, boxOf(name, stand), 0)) this.#isAstray = true;
    if (!this.#isAstray && isShown) return;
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
    const spot = roomFor(sight, { w: w * cell, h: h * cell }, cell);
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
  return drawn({ x: x - sheet.x * cell, y: y - sheet.y * cell, w: sheet.w * cell, h: sheet.h * cell }, cell);
};

/** A sheet without the light around its sign, which may lie over anything. */
const drawn = ({ x, y, w, h }: Box, cell: number): Box => ({ x: x + LIGHT * cell, y: y + LIGHT * cell, w: w - 2 * LIGHT * cell, h: h - 2 * LIGHT * cell });

/** Where the page's head ends. The name of a group stands lower, and beside it there is only this room. */
const headOf = (sight: Sight, x: number): number => Math.min(sight.sky(x).from, sight.sky(x).to);

/** Whether nothing that is read stands in that box, and all of it is on the ground. */
function isRoom(sight: Sight, { x, y, w, h }: Box, gap: number): boolean {
  const { tall, scale: s, die, labels, ground } = sight;
  if (x < 4 * s || y < headOf(sight, x) - 0.5 || y + h > tall - 8 * s) return false;
  if (x < die.x + DIE.x * s && y + h > die.y - DIE.y * s) return false;
  const edge = (at: number) => ground.x + Math.sqrt(Math.max(0, ground.r ** 2 - (at - ground.y) ** 2));
  if (x + w > Math.min(edge(y), edge(y + h)) - 2 * s) return false;
  // All covers at the top count, so that it doesn't come and go with each that passes.
  if (sight.covers.some((cover) => cover.y < tall * TOP && cover.x - cover.w / 2 < x + w * FULL + gap / 2)) return false;
  return !labels.some((label) => label.seen > READ && isOver({ x, y, w, h }, label, label.what === "word" ? Math.min(gap, TO_WORD * s) : gap));
}
/** Whether a name comes into a box, however it is turned. */
function isOver({ x, y, w, h }: Box, { x: nameX, y: nameY, half, size, high = size / 2, turn, what }: Label, gap: number): boolean {
  const [c, s] = [Math.abs(Math.cos(turn)), Math.abs(Math.sin(turn))];
  const [dx, dy] = [x + w / 2 - nameX, y + h / 2 - nameY];
  const [along, down] = [Math.abs(dx * Math.cos(turn) + dy * Math.sin(turn)), Math.abs(dy * Math.cos(turn) - dx * Math.sin(turn))];
  const tall = what === "word" ? high : size * 0.8;
  // They are apart if they are so along one side of either.
  return Math.abs(dx) < w / 2 + half * c + tall * s + gap && Math.abs(dy) < h / 2 + half * s + tall * c + gap && along < half + (w * c + h * s) / 2 + gap && down < tall + (w * s + h * c) / 2 + gap;
}
/** A free box beside the name of the group in the middle. */
function roomFor(sight: Sight, { w, h }: Pick<Box, "w" | "h">, cell: number): Point | null {
  const { scale: s, group } = sight;
  const own = nameOf(sight, group);
  if (!own) return null;
  const x = own.x + own.half + 6 * s;
  // Right below the page's head it can't go up any further.
  const top = headOf(sight, x) - LIGHT * cell;
  const y = [0, 4, -4, 8, -8, 12].map((off) => Math.max(top, own.y - h / 2 + off * s)).find((at) => isRoom(sight, drawn({ x, y: at, w, h }, cell), GAP * s));
  return y === undefined ? null : { x, y };
}
