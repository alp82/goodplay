import type { Sight } from "../../moments.ts";
import { LANDS } from "../../words.ts";
import { COLUMNS, OPEN } from "../../groups.ts";
import type { Pass } from "../../paint/glass.ts";
import type { Bring } from "../later.ts";
import type { Moving } from "../moving.ts";
import { Cast } from "./cast.ts";
import { Sheets, sheetOf } from "./sheets.ts";
import { SideSign } from "./side-sign.ts";
import { SkySign } from "./sky-sign.ts";

/** Faster than this it is known early where the wheel comes to rest, in pixels a second. */
const FAR = 300;
/** After so many milliseconds of rest the signs on both sides are fetched. */
const RESTED = 300;

/** The signs of the groups. Each group has one, and it is there where groups and words are. */
export class Signs {
  readonly #sheets: Sheets;
  readonly #cast: Cast;
  #stage: SkySign | SideSign | null = null;
  #rested = 0;
  #group = "";

  constructor(bring: Bring) {
    this.#sheets = new Sheets(bring);
    this.#cast = new Cast(this.#sheets);
  }

  get passes(): Pass[] {
    return [this.#sheets];
  }
  tick(sight: Sight, moving: Moving): void {
    this.#sheets.begin();
    this.#stage ??= sight.isPhone ? new SideSign(this.#cast) : new SkySign(this.#cast);
    if (sight.z > COLUMNS - 1 && sight.z < OPEN + 0.2) this.#asks(sight, moving);
    this.#stage.tick(sight, moving);
    this.#cast.tick(sight, sight.isPhone ? 0 : moving.drift);
    if (this.#sheets.isBusy) sight.glass.under("ground", this.#sheets);
  }
  /** The one in the middle, those that come next, and the one at which the wheel will rest. */
  #asks({ group, rests, since, scale }: Sight, { runs }: Moving): void {
    this.#rested = group === this.#group && Math.abs(runs) < 40 * scale ? this.#rested + since : 0;
    this.#group = group;
    const here = LANDS.findIndex(({ name }) => name === group);
    const isResting = this.#rested > RESTED;
    if (isResting) for (const by of [1, -1]) this.#ask(here + by);
    else if (Math.abs(runs) > 20) for (const by of [2, 1]) this.#ask(here - by * Math.sign(runs));
    if (Math.abs(runs) > FAR * scale) this.#ask(landAt(rests));
    this.#ask(here);
  }
  #ask(land: number): void {
    const name = sheetOf(LANDS.at(land % LANDS.length)?.name ?? "");
    if (name) this.#sheets.ask(name);
  }
}

const WORDS = LANDS.at(-1)!.to;
function landAt(at: number): number {
  const word = ((Math.round(at) % WORDS) + WORDS) % WORDS;
  return LANDS.findIndex(({ to }) => word < to);
}
