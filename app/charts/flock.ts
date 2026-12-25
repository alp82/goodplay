/** Where a cover is or should be: its middle, and how wide it is. */
export interface Perch {
  x: number;
  y: number;
  w: number;
}

interface Send {
  id: number;
  /** The picture as it already hangs there. A new `img` of it would be empty for a moment. */
  image: HTMLImageElement;
  from: Perch;
  /** Where it belongs now. Null when nothing is there any more. */
  goal: () => Perch | null;
  onLand: () => void;
  /** Almost there: the words may come. */
  onNear: () => void;
}
interface Bird extends Pick<Send, "goal" | "onLand" | "onNear"> {
  el: HTMLElement;
  /** How wide it is without its scale. */
  wide: number;
  at: [x: number, y: number, w: number];
  speed: [number, number, number];
}

const [PULL, BRAKE] = [150, 23];
/** So many pixels before its place its words come. */
const NEAR = 60;
export const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Painted at once from where it already hangs. Otherwise loaded. */
export function pictureOf(from: HTMLImageElement, wide: number): HTMLElement {
  if (!from.complete || from.naturalWidth === 0) return Object.assign(document.createElement("img"), { decoding: "sync", alt: "", src: from.currentSrc || from.src });
  const w = Math.min(from.naturalWidth, Math.ceil(wide * devicePixelRatio));
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: Math.round((w * 4) / 3) });
  const scale = Math.max(canvas.width / from.naturalWidth, canvas.height / from.naturalHeight);
  const [across, down] = [from.naturalWidth * scale, from.naturalHeight * scale];
  const pen = canvas.getContext("2d");
  if (pen) pen.imageSmoothingQuality = "high";
  pen?.drawImage(from, (canvas.width - across) / 2, (canvas.height - down) / 2, across, down);
  return canvas;
}

/** Covers that travel to their new places. Each is on a spring, so it can be sent elsewhere at any moment and never blocks a hand. */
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
    return bird ? { x: bird.at[0], y: bird.at[1], w: bird.at[2] } : null;
  }

  send({ id, image, from, goal, onLand, onNear }: Send): void {
    const known = this.#birds.get(id);
    if (known) {
      known.onLand();
      Object.assign(known, { goal, onLand, onNear });
      return;
    }
    const wide = Math.max(from.w, goal()?.w ?? 0, 60);
    const el = this.#above().appendChild(pictureOf(image, wide));
    el.style.width = `${wide}px`;
    const bird: Bird = { el, wide, at: [from.x, from.y, from.w], speed: [0, 0, 0], goal, onLand, onNear };
    this.#birds.set(id, bird);
    draw(bird);
    if (!this.#frame) {
      this.#last = performance.now();
      this.#frame = requestAnimationFrame(this.#step);
    }
  }
  /** One that has no place in the new list goes out where it was. */
  leaves(id: number, from: Perch, image: HTMLImageElement | null): void {
    const known = this.#birds.get(id);
    if (known) this.#end(id, known);
    if (!image) return;
    const el = this.#above().appendChild(pictureOf(image, from.w));
    el.style.width = `${from.w}px`;
    const at = `translate(${from.x - from.w / 2}px, ${from.y - from.w / 1.5}px)`;
    const move = el.animate([{ opacity: 1, transform: at }, { opacity: 0, transform: `${at} translateY(-18px) scale(0.95)` }], { duration: 300, easing: "ease-in", fill: "both" });
    void move.finished.finally(() => el.remove());
  }
  #end(id: number, bird: Bird): void {
    this.#birds.delete(id);
    bird.onLand();
    bird.el.remove();
  }
  readonly #step = (now: number): void => {
    const since = Math.min(0.05, (now - this.#last) / 1000);
    this.#last = now;
    for (const [id, bird] of this.#birds) {
      const goal = bird.goal();
      if (goal) pull(bird, goal, since);
      if (!goal || hasLanded(bird, goal)) this.#end(id, bird);
      else draw(bird);
    }
    this.#frame = this.#birds.size > 0 ? requestAnimationFrame(this.#step) : 0;
  };
}

function draw({ el, at: [x, y, w], wide }: Bird): void {
  el.style.transform = `translate(${x - wide / 2}px, ${y - wide / 1.5}px) scale(${w / wide})`;
}

/** A step of its springs, in pieces so small that a slow computer can't throw it off. */
function pull({ at, speed }: Bird, goal: Perch, since: number): void {
  const to = [goal.x, goal.y, goal.w];
  for (let left = since; left > 0; left -= 0.008) {
    const dt = Math.min(0.008, left);
    for (let k = 0; k < 3; k += 1) {
      speed[k]! += (PULL * (to[k]! - at[k]!) - BRAKE * speed[k]!) * dt;
      at[k]! += speed[k]! * dt;
    }
  }
}

/** Says when it comes near, and whether it is there. */
function hasLanded({ at: [x, y, w], speed, onNear }: Bird, goal: Perch): boolean {
  const far = Math.hypot(goal.x - x, goal.y - y);
  if (far < NEAR) onNear();
  return far < 1.2 && Math.abs(goal.w - w) < 1 && Math.hypot(speed[0], speed[1]) < 30;
}
export const flock = new Flock();
