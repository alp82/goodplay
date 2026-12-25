import { addressOf } from "../components/arriving.ts";

/** Where a cover is or should be: its middle, and how wide it is. */
export interface Perch {
  x: number;
  y: number;
  w: number;
  turn?: number;
  /** It stands behind the planet, or isn't in sight. */
  isHidden?: boolean;
  /** Not its end yet: the planet is still on its way. */
  waits?: boolean;
}
type Goal = () => Perch | null;

interface Bird {
  el: HTMLElement;
  /** How wide it is without its scale. */
  wide: number;
  at: [x: number, y: number, w: number, turn: number];
  speed: [number, number, number, number];
  goal: Goal;
  born: number;
  wait: number;
  shown: number;
  /** It goes out where it lands. Otherwise the real one takes its place. */
  fades: boolean;
  onLand: () => void;
  onNear: (() => void) | undefined;
  landed: number;
}

export interface Send {
  id: number;
  image: string | null;
  /** Where the picture already hangs. A new `img` of it would be empty for a moment. */
  element?: HTMLImageElement | null;
  from: Perch;
  goal: Goal;
  wait?: number;
  fades?: boolean;
  onLand?: () => void;
  /** Almost there: the words may come. */
  onNear?: (() => void) | undefined;
}

const [PULL, BRAKE] = [150, 23];
export const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Painted at once from where it already hangs. Otherwise loaded. */
function pictureOf(image: string, from: HTMLImageElement | null | undefined, wide: number): HTMLElement {
  if (from?.complete && from.naturalWidth > 0) {
    const w = Math.min(from.naturalWidth, Math.ceil(wide * devicePixelRatio));
    const canvas = Object.assign(document.createElement("canvas"), { width: w, height: Math.round((w * 4) / 3) });
    const scale = Math.max(canvas.width / from.naturalWidth, canvas.height / from.naturalHeight);
    const [across, down] = [from.naturalWidth * scale, from.naturalHeight * scale];
    const pen = canvas.getContext("2d");
    if (pen) pen.imageSmoothingQuality = "high";
    pen?.drawImage(from, (canvas.width - across) / 2, (canvas.height - down) / 2, across, down);
    return canvas;
  }
  const img = Object.assign(document.createElement("img"), { decoding: "sync", alt: "" });
  img.src = image.includes("/") ? image : addressOf(image, "cover_big");
  return img;
}

/** Covers that travel between a planet and Charts. Each is on a spring, so it can be sent elsewhere at any moment and never blocks a hand. */
class Flock {
  readonly #birds = new Map<number, Bird>();
  #layer: HTMLElement | null = null;
  #frame = 0;
  #last = 0;

  /** What they fly in, above the page. */
  #above(): HTMLElement {
    return (this.#layer ??= document.body.appendChild(Object.assign(document.createElement("div"), { className: "flock" })));
  }
  /** Where one is now, for whoever sends it on. */
  whereIs(id: number): Perch | null {
    const bird = this.#birds.get(id);
    return bird ? { x: bird.at[0], y: bird.at[1], w: bird.at[2], turn: bird.at[3] } : null;
  }

  send({ id, image, element, from, goal, wait = 0, fades = false, onLand = () => {}, onNear }: Send): void {
    if (!image || isCalm()) return onLand();
    const known = this.#birds.get(id);
    if (known) {
      known.onLand();
      Object.assign(known, { goal, fades, onLand, onNear, landed: 0 });
      return;
    }
    const layer = this.#above();
    const wide = Math.max(from.w, goal()?.w ?? 0, 60);
    const el = layer.appendChild(pictureOf(image, element, wide));
    el.style.width = `${wide}px`;
    const bird: Bird = { el, wide, at: [from.x, from.y, from.w, from.turn ?? 0], speed: [0, 0, 0, 0], goal, born: performance.now() + wait, wait, shown: from.isHidden ? 0 : 1, fades, onLand, onNear, landed: 0 };
    this.#birds.set(id, bird);
    this.#draw(bird);
    if (!this.#frame) {
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#step);
    }
  }
  /** One that has no place in the new list goes out where it was. */
  leaves({ from, image, element }: { from: Perch; image: string | null; element: HTMLImageElement | null }, wait: number): void {
    if (!image) return;
    const el = this.#above().appendChild(pictureOf(image, element, from.w));
    el.style.width = `${from.w}px`;
    const at = `translate(${from.x - from.w / 2}px, ${from.y - from.w / 1.5}px)`;
    const move = el.animate([{ opacity: 1, transform: at }, { opacity: 0, transform: `${at} translateY(-18px) scale(0.95)` }], { duration: 300, delay: wait, easing: "ease-in", fill: "both" });
    void move.finished.finally(() => el.remove());
  }
  #end(id: number, bird: Bird): void {
    this.#birds.delete(id);
    bird.onLand();
    bird.el.remove();
  }
  #draw({ el, at: [x, y, w, turn], wide, shown }: Bird): void {
    el.style.transform = `translate(${x - wide / 2}px, ${y - wide / 1.5}px) rotate(${turn}rad) scale(${w / wide})`;
    el.style.opacity = String(shown);
  }
  readonly #step = (now: number): void => {
    const since = Math.min(0.05, (now - this.#last) / 1000);
    this.#last = now;
    for (const [id, bird] of this.#birds) {
      const goal = now >= bird.born ? bird.goal() : null;
      if (goal) pull(bird, goal, since);
      if (goal && arrives(bird, goal, now, since)) this.#end(id, bird);
      else this.#draw(bird);
    }
    this.#frame = this.#birds.size > 0 ? requestAnimationFrame(this.#step) : 0;
  };
}

/** A step of its springs, in pieces so small that a slow computer can't throw it off. */
function pull({ at, speed }: Bird, goal: Perch, since: number): void {
  const to = [goal.x, goal.y, goal.w, goal.turn ?? 0];
  for (let left = since; left > 0; left -= 0.008) {
    const dt = Math.min(0.008, left);
    for (let k = 0; k < 4; k += 1) {
      speed[k]! += (PULL * (to[k]! - at[k]!) - BRAKE * speed[k]!) * dt;
      at[k]! += speed[k]! * dt;
    }
  }
}

/** Says what has to be said when it comes near and when it lands. True when nothing is left to see of it. */
function arrives(bird: Bird, goal: Perch, now: number, since: number): boolean {
  const far = Math.hypot(goal.x - bird.at[0], goal.y - bird.at[1]);
  if (bird.onNear && !goal.waits && far < 60) {
    bird.onNear();
    bird.onNear = undefined;
  }
  if (goal.isHidden) bird.shown = Math.max(0, bird.shown - since * 3.5);
  else if (bird.landed === 0) bird.shown = Math.min(1, bird.shown + since * 6);
  const isThere = far < 1.2 && Math.abs(goal.w - bird.at[2]) < 1 && Math.hypot(bird.speed[0], bird.speed[1]) < 30;
  if (isThere && !goal.waits && bird.landed === 0) {
    bird.landed = now;
    bird.onLand();
    bird.onLand = () => {};
  }
  if (bird.landed > 0 && bird.fades) bird.shown -= since * 5;
  if (bird.landed > 0 && !bird.fades) return true;
  return bird.shown <= 0 && (bird.landed > 0 || goal.isHidden === true);
}
export const flock = new Flock();
