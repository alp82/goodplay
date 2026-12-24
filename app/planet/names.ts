import type { MapHead } from "../../core/planet/address.ts";
import { directionOf } from "../../core/planet/grid.ts";
import type { Camera, Point } from "./camera.ts";
import { clamp } from "./motion.ts";

/** Milliseconds between two looks at which names have room, and in which old ones go. */
const [LOOK_AFTER, GOES_IN] = [140, 120];
/** Names further out than this would be read from the side. */
const FACES_US = 0.34;

interface Name {
  at: Point;
  element: HTMLElement;
  wide: number;
  seen: number;
  isOn: boolean;
}

/** The names on the smaller planet of what was found. It has less room than the whole one, so they stay inside its edge. */
export class Names {
  readonly #sky: HTMLElement;
  #names: Name[] = [];
  #lookedAt = 0;
  isMoving = false;

  constructor(sky: HTMLElement) {
    this.#sky = sky;
  }

  leave(): void {
    for (const { element } of this.#names) element.remove();
    this.#names = [];
  }

  /** The old ones fade where they are, because the covers below them leave. */
  show(regions: MapHead["regions"]): void {
    for (const { element } of this.#names) element.animate({ opacity: 0 }, { duration: GOES_IN, fill: "forwards" }).finished.then(() => element.remove(), () => element.remove());
    this.#names = regions.map(({ name, lat, lon }) => {
      const element = document.createElement("span");
      element.textContent = name;
      this.#sky.append(element);
      return { at: directionOf(lat, lon), element, wide: 0, seen: 0, isOn: false };
    });
    for (const name of this.#names) name.wide = name.element.offsetWidth;
    [this.#lookedAt, this.isMoving] = [0, regions.length > 0];
  }

  draw(camera: Camera, now: number): void {
    const looks = now - this.#lookedAt > LOOK_AFTER;
    if (looks) this.#lookedAt = now;
    this.isMoving = false;
    const taken: [x: number, y: number, wide: number][] = [];
    const [middleX, middleY] = [camera.width * (0.5 + camera.aside), camera.height * (0.5 + camera.down)];
    const size = clamp(camera.edge / 420, 0.62, 1);
    for (const name of this.#names) {
      const { x, y, facing } = camera.screen(name.at, 0.03);
      if (looks) {
        const wide = (name.wide * size) / 2;
        const room = Math.sqrt(Math.max(0, camera.edge ** 2 - (y - middleY) ** 2));
        name.isOn = facing > FACES_US && Math.abs(x - middleX) + wide < room && !taken.some(([ox, oy, other]) => Math.abs(ox - x) < wide + other + 14 && Math.abs(oy - y) < 46 * size);
        if (name.isOn) taken.push([x, y, wide]);
      }
      const wants = name.isOn ? 1 : 0;
      name.seen += (wants - name.seen) * 0.16;
      if (Math.abs(wants - name.seen) < 0.01) name.seen = wants;
      else this.isMoving = true;
      name.element.style.opacity = name.seen.toFixed(3);
      name.element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${size.toFixed(3)})`;
    }
  }
}
