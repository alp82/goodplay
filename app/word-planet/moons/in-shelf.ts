import { drawWall } from "../draw-side-covers.ts";
import { colorOf } from "../draw-words.ts";
import { WALL } from "../groups.ts";
import { between, type Look } from "../look.ts";
import { clamp, type Hit, mix, type Play, smooth } from "../play.ts";
import type { Side } from "../side.ts";
import type { Wall } from "../walls.ts";
import type { Orb } from "./moon.ts";
import type { Inside, Opening } from "./opened.ts";
import { COVER } from "./shape.ts";

/** On a phone the moons stay below the page's head, and the games of the one that is open spread from there over the window. */
export class InShelf implements Opening {
  readonly #play: Play;
  readonly #side: Side;
  /** The one that was open before this one. Its games go while the new ones come. */
  #leaving: { wall: Wall; from: Orb; t: number; secret: number } | null = null;
  #last: { wall: Wall; from: Orb; secret: number } | null = null;
  constructor(play: Play, side: Side) {
    [this.#play, this.#side] = [play, side];
  }
  readonly foot = null;
  look(own: Look, m: number): Look {
    this.#side.walled = smooth(0.5, 1.4, m);
    return m === 0 ? own : between(own, this.#side.at(WALL), smooth(0, 1.35, m));
  }
  camera(): (at: Orb) => Orb {
    return (at) => at;
  }

  draw({ list, wall, home, m, give, now, since }: Inside): void {
    const spread = smooth(0.45, 2, m);
    if (spread === 0) return void ([this.#leaving, this.#last] = [null, null]);
    const secret = this.#play.secrets.of(list.map(({ word }) => word));
    if (this.#last && this.#last.wall !== wall && m > 1.8) this.#leaving = { ...this.#last, t: 0 };
    this.#last = { wall, from: home, secret };
    const leaving = this.#leaving;
    if (leaving) {
      leaving.t = this.#play.calm ? 1 : leaving.t + since / 520;
      if (leaving.t >= 1) this.#leaving = null;
      else this.#covers(leaving.wall, leaving.from, { e: 1, alpha: 1 - smooth(0, 0.5, leaving.t), now, give, secret: leaving.secret });
    }
    const e = this.#leaving ? smooth(0.1, 1, this.#leaving.t) : spread;
    this.#covers(wall, home, { e, alpha: smooth(0, 0.22, e), now, give, secret });
  }
  #covers(wall: Wall, home: Orb, { e, alpha, now, give, secret }: { e: number; alpha: number; now: number; give: number; secret: number }): void {
    const side = this.#side;
    const { wallTile, wallDown, wallY, scale: s } = side;
    wall.wheel.rings[0]!.size = wallDown;
    drawWall(side, wall.games, {
      roll: wall.wheel.at, alpha: alpha * wall.shown(now), light: 1, isFew: wall.isFew, most: 6, by: 0, secret,
      place(j, c, out) {
        out.x = mix(home.x + (j - 1) * home.r * 0.4, 12 * s + (j + 0.5) * (wallTile + 6 * s), e);
        out.y = mix(home.y + clamp(c * 0.5, -0.7, 0.7) * home.r, wallY + c * wallDown, e);
        out.w = mix(home.r * COVER, wallTile * (1 + 0.03 * give), e);
        out.seen = Math.abs(c) > 1.5 ? smooth(0.1, 0.6, e) : 1;
        out.turn = 0;
      },
    });
  }

  drawWords({ list, m }: Inside): void {
    const seen = smooth(1.25, 1.9, m);
    if (seen === 0) return;
    const { text, scale: s } = this.#side;
    const lines = text.foot(list.map(({ word }) => word));
    for (const line of lines) this.#play.glass.say(line.text, line.x, line.y + (1 - seen) * 30 * s, line.size, { alpha: seen, color: colorOf(line.word.area) });
  }
  coverAt(row: number): Hit | null {
    return this.#play.hit(this.#side.spotOf(1, row - 1));
  }
}
