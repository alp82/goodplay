import { type Lands, landings, type Seen } from "../back/landings.ts";
import { placeOf } from "./hits.ts";
import type { Landing } from "./landing.ts";
import type { Pictures } from "./pictures.ts";
import type { Hit, Play } from "./play.ts";
import type { Scene } from "./scene.ts";
import type { Side } from "./ripple.ts";

/** While covers are still on their way to a wall that nobody sees, it asks for them so often: every so many milliseconds, and in at least and at most so many pictures. */
const [EVERY, LEAST, MOST] = [70, 6, 40];

interface Parts {
  element: HTMLElement;
  play: Play;
  scene: Scene;
  pictures: Pictures;
  landing: Landing;
  /** The covers of the last picture. */
  hits: () => Hit[];
}

/** The wall while the page of one of its games lies above it, and on the way there and back. */
export class BelowPage implements Lands {
  readonly #parts: Parts;
  /** The cover that somebody opened, where it hangs on the wall. */
  #own: Hit | null = null;
  /** The keys mean what hangs in the middle, so for them it stays there. */
  #isByKeys = false;
  #isAsleep = false;
  #soon: ReturnType<typeof setTimeout> | undefined;
  constructor(parts: Parts) {
    this.#parts = parts;
    landings.set(parts.element, this);
  }
  get isNear(): boolean {
    const { play, scene } = this.#parts;
    return scene.isNear && !play.glass.isLost;
  }
  opens(hit: Hit): void {
    const { landing, scene, hits } = this.#parts;
    this.#own = landing.isOn ? landing.placeOf(hit) : (placeOf(hit, hits()) ?? hit);
    this.#isByKeys = scene.isByKeys;
  }

  goes(to: Side, { isOwn, page, light, isHidden, onCover }: Seen): Promise<boolean> {
    clearTimeout(this.#soon);
    const { landing, play, scene, pictures } = this.#parts;
    // The page is there a moment before all of the wall has gone. Whoever turns round by then finds it turned, too.
    if (isHidden) landing.stops();
    if (to === "wall" && !landing.isOn) this.#turns({ isOwn, page });
    const landed = landing.goes(to, { own: isOwn ? this.#own : null, seen: { page, light, onCover }, around: scene.around(), high: play.deep });
    // The first picture is there before the page has begun to leave.
    pictures.draw();
    pictures.goOn();
    return landed.then((hasLanded) => {
      if (hasLanded && this.#isAsleep) pictures.stop();
      return hasLanded;
    });
  }
  waits(seen: Pick<Seen, "page" | "isOwn">): void {
    clearTimeout(this.#soon);
    if (this.#parts.landing.isOn || !this.isNear) return;
    this.#turns(seen);
    this.#brings(0);
  }
  sleep(isAsleep: boolean): void {
    const { landing, pictures, play } = this.#parts;
    this.#isAsleep = isAsleep;
    play.pointer = null;
    if (!isAsleep) {
      clearTimeout(this.#soon);
      return pictures.goOn();
    }
    // On the way to the page it goes on until that is there.
    if (!landing.isOn) pictures.stop();
  }
  leave(): void {
    clearTimeout(this.#soon);
    landings.delete(this.#parts.element);
  }

  /** Turns the wall until the opened cover hangs where the page has it, while nobody sees that. */
  #turns({ isOwn, page: { left, top, width } }: Pick<Seen, "page" | "isOwn">): void {
    const { scene, pictures, hits } = this.#parts;
    if (!isOwn || !this.#own) return;
    this.#measures();
    // Where it hangs by now, in this window.
    pictures.draw(true);
    this.#own = placeOf(this.#own, hits()) ?? this.#own;
    if (!this.#isByKeys) Object.assign(this.#own, scene.turnsTo(this.#own, { x: left + width / 2, y: top + width / 1.5 }));
  }
  /** Somebody may have made the window larger while the page was there, and the wall hears of that only later. */
  #measures(): void {
    const { play, element } = this.#parts;
    const [wide, deep] = [element.clientWidth, element.clientHeight];
    if (wide === 0 || (wide === play.wide && deep === play.deep)) return;
    const more = deep - play.deep;
    [play.wide, play.deep, play.tall, play.free] = [wide, deep, play.tall + more, play.free + more];
    [play.glass.wide, play.glass.tall] = [wide, deep];
  }
  /** Draws what nobody sees, until the covers are there. */
  #brings(times: number): void {
    const { landing, pictures, play } = this.#parts;
    if (!this.#isAsleep || landing.isOn || times >= MOST || (times >= LEAST && !play.glass.covers.isBusy)) return;
    pictures.draw(true);
    this.#soon = setTimeout(() => this.#brings(times + 1), EVERY);
  }
}
