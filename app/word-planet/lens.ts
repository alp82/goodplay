import type { Told } from "./book.ts";
import { clamp, type Hit, type Play } from "./play.ts";

/** How wide a small cover becomes, so that one can want it, and in how many milliseconds. */
const [WIDE, WIDE_PHONE, TAKES] = [148, 96, 170];
/** A cover that is larger than this comes closer where it stands. */
const LARGE = 140;
/** One that is hidden is large enough for a press from this width on. */
const LARGE_ENOUGH = 120;
/** The page's head and the edge of the window stay free. */
const [HEAD, EDGE] = [92, 6];

/** The cover under a mouse comes closer, with its name and score below it. */
export class Lens {
  readonly #play: Play;
  readonly #plate: HTMLElement;
  readonly #onShow: (game: Told | null) => void;
  #game = -1;
  #since = 0;
  /** Where it lies now, for whoever opens it. */
  get hit(): Hit | null {
    return this.#play.near;
  }

  constructor(play: Play, plate: HTMLElement, onShow: (game: Told | null) => void) {
    [this.#play, this.#plate, this.#onShow] = [play, plate, onShow];
  }

  draw(under: Hit | null, now: number, busy = false): void {
    if (busy !== this.#plate.hasAttribute("aria-busy")) {
      if (busy) this.#plate.setAttribute("aria-busy", "true");
      else this.#plate.removeAttribute("aria-busy");
    }
    const { veil } = this.#play;
    // What is hidden tells no name.
    const isHidden = under !== null && !veil.isTold(under.secret ?? 0, under.game);
    const game = under && !isHidden ? under.game : -1;
    if (game !== this.#game) {
      [this.#game, this.#since] = [game, now];
      this.#names(game);
    }
    this.#play.near = null;
    // A large one that is hidden stays where it is, under the hand that the birds see.
    if (!under || (isHidden && under.w > LARGE_ENOUGH)) return;
    const { wide, tall, isPhone, calm, glass } = this.#play;
    const grown = calm ? 1 : 1 - (1 - clamp((now - this.#since) / TAKES, 0, 1)) ** 3;
    const w = under.w + (Math.max(under.w * 1.035, isPhone ? WIDE_PHONE : WIDE) - under.w) * grown;
    const x = clamp(under.x, w / 2 + EDGE, wide - w / 2 - EDGE);
    const y = under.w > LARGE ? under.y : clamp(under.y, w / 1.5 + HEAD, tall - w / 1.5 - EDGE);
    const turn = (under.turn ?? 0) * (under.w > 100 ? 1 : 1 - grown);
    const near = { game: under.game, x, y, w, turn, secret: under.secret };
    this.#play.near = near;
    glass.put(under.game, x, y, w, { turn, light: 1.06, glow: 0.6 * grown, shadow: 1, secret: under.secret });
    veil.corner(near);
    Object.assign(this.#plate.style, { left: `${x - w / 2}px`, top: `${y + w / 1.5 - 1}px`, width: `${w}px`, fontSize: `${clamp(w / 13.5, 11, 23)}px`, transform: `rotate(${turn}rad)`, transformOrigin: `${w / 2}px ${-w / 1.5}px` });
  }

  /** Its name may still be on its way, and by then the pointer elsewhere. */
  #names(game: number): void {
    if (game < 0) return this.#onShow(null);
    const { book } = this.#play;
    const told = book.told(game);
    this.#onShow(told ?? null);
    if (!told) void book.name(game).then((own) => this.#game === game && own && this.#onShow(own));
  }
}
