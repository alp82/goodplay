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
  /** As the wall of a word, so that the planet can take it over and nobody sees that. */
  #covers(wall: Wall, home: Orb, { e, alpha, now, give, secret }: { e: number; alpha: number; now: number; give: number; secret: number }): void {
    const { wall: own, wallDown } = this.#side;
    const { wheel, games } = wall;
    wheel.rings[0]!.size = wallDown;
    const order = own.rowsFor(wall.count ?? Infinity);
    const all = alpha * wall.shown(now);
    for (const game of own.inSight(games.length, order, wheel.at)) {
      const { row, column } = order.placeOf(game);
      const off = row - wheel.at;
      const to = own.spotOf(column, off);
      const [x, y] = [mix(home.x + (column - 1) * home.r * 0.4, to.x, e), mix(home.y + clamp(off * 0.5, -0.7, 0.7) * home.r, to.y, e)];
      const seen = all * own.air(y) * (Math.abs(off) > 1.5 ? smooth(0.1, 0.6, e) : 1);
      if (seen > 0.02) this.#play.put(games[game % games.length]!, x, y, mix(home.r * COVER, own.tile * (1 + 0.03 * give), e), { alpha: seen, light: 1, shadow: 0.7, secret });
    }
  }
  drawWords({ list, m }: Inside): void {
    const seen = smooth(1.25, 1.9, m);
    if (seen > 0) this.#side.picture.foot(list.map(({ word }) => word), seen, { x: 0, y: (1 - seen) * 30 * this.#side.scale });
  }
  coverAt(row: number): Hit | null {
    return this.#play.hit(this.#side.spotOf(1, row - 1));
  }
}
