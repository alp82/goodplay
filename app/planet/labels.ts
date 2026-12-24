import { directionOf } from "../../core/planet/grid.ts";
import type { MapHead } from "../../core/planet/address.ts";
import type { Camera, Point } from "./camera.ts";
import { clamp, NARROW } from "./motion.ts";

/** How well a name of each level can be seen from so high: those of large parts from far away, those of small ones up close. */
const SEEN: ((high: number) => number)[] = [
  (high) => clamp((high - 0.9) / 0.25, 0, 1),
  (high) => clamp((high - 0.36) / 0.1, 0, 1) * clamp((2.2 - high) / 0.3, 0, 1),
  (high) => clamp((high - 0.19) / 0.05, 0, 1) * clamp((0.46 - high) / 0.1, 0, 1),
];
/** Milliseconds between two looks at which names have room. */
const LOOK_AFTER = 140;
/** Names further out than this would be read from the side. */
const [FACES_US, TURNS_AWAY] = [0.26, 0.2];

interface Label {
  level: number;
  at: Point;
  element: HTMLElement;
  width: number;
  seen: number;
  isOn: boolean;
}

/** The buttons for the height stand in the lower right corner. */
const TOOLS = { wide: 76, tall: 136 };

/** What has to stay free of names, in pixels from each edge. */
export interface Frame {
  top: number;
  right: number;
  bottom: number;
}

/** The names of the regions above the covers. Two of them never stand on each other. */
export class Labels {
  readonly #labels: Label[];
  #lookedAt = 0;
  isMoving = false;

  constructor(sky: HTMLElement, regions: MapHead["regions"]) {
    this.#labels = regions.map(({ name, level, lat, lon }) => {
      const element = document.createElement("span");
      element.textContent = name;
      element.dataset.level = String(level);
      sky.append(element);
      return { level, at: directionOf(lat, lon), element, width: 0, seen: 0, isOn: false };
    });
    for (const label of this.#labels) label.width = label.element.offsetWidth;
  }

  leave(): void {
    for (const { element } of this.#labels) element.remove();
  }

  /** `strength` is how much names count right now. While somebody looks at what they have found they step back. */
  draw(camera: Camera, frame: Frame, strength: number, now: number): void {
    const { high } = camera.view;
    const looks = now - this.#lookedAt > LOOK_AFTER;
    if (looks) this.#lookedAt = now;
    this.isMoving = false;
    const taken: [x: number, y: number, wide: number, tall: number][] = [];
    const [middleX, middleY] = [camera.width * (0.5 + camera.aside), camera.height * (0.5 + camera.down)];
    // A small planet has small names, and none of them reaches over its edge.
    const small = clamp(camera.edge / 420, camera.width < NARROW ? 0.8 : 0.62, 1);
    for (const label of this.#labels) {
      const seen = SEEN[label.level]!(high) * strength;
      if (seen <= 0 && label.seen <= 0) continue;
      const { x, y, facing } = camera.screen(label.at, 0.03);
      if (looks) {
        const half = (label.width * small) / 2;
        const [wide, tall] = label.level === 0 ? [half + 26 * small, 34 * small] : [half + 16, 24];
        const isOnGround = Math.hypot(Math.abs(x - middleX) + half, y - middleY) < camera.edge;
        label.isOn = seen > 0 && facing > FACES_US && isOnGround && isInside(camera, frame, { x, y, wide: wide * 0.8 }) && !taken.some(([ox, oy, ow, oh]) => Math.abs(ox - x) < wide + ow && Math.abs(oy - y) < tall + oh);
        if (label.isOn) taken.push([x, y, wide, tall]);
      }
      const wants = label.isOn ? seen * clamp((facing - TURNS_AWAY) * 5, 0, 1) : 0;
      label.seen += (wants - label.seen) * 0.16;
      if (Math.abs(wants - label.seen) < 0.01) label.seen = wants;
      else this.isMoving = true;
      const size = small * (label.level === 0 ? 1 : 1 - clamp((high - 0.8) * 1.2, 0, 0.36));
      label.element.style.opacity = label.seen.toFixed(3);
      label.element.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) translate(-50%, -50%) scale(${size.toFixed(3)})`;
    }
  }
}

function isInside({ width, height }: Camera, { top, right, bottom }: Frame, { x, y, wide }: { x: number; y: number; wide: number }): boolean {
  const isBesideTools = y > height - bottom - TOOLS.tall && x > width - right - TOOLS.wide - wide;
  return x > wide && x < width - right - wide && y > top && y < height - bottom && !isBesideTools;
}
