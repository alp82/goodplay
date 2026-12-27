import type { View } from "./camera.ts";
import type { Globe } from "./globe.ts";
import { clamp, closeUp, type Hand, NEAREST, type Room, STEEPEST, tilted, wholeFrom, wishedFor } from "./motion.ts";

/** Where on a stage a pointer is, also while the stage is larger on its way back from a game's page. */
export function handOn(stage: HTMLElement, { clientX, clientY }: MouseEvent): Hand {
  const { left, top, width } = stage.getBoundingClientRect();
  const by = stage.clientWidth / width || 1;
  return { x: (clientX - left) * by, y: (clientY - top) * by };
}

/** Whether a key is pressed alone, and not as part of a command. On many keyboards "+" or "=" needs Shift. */
export const isAlone = ({ key, altKey, ctrlKey, metaKey, shiftKey }: KeyboardEvent): boolean => !(altKey || ctrlKey || metaKey || (shiftKey && !"+=-".includes(key)));

/** What the arrow keys that are held push in so many milliseconds, in pixels. A small planet would spin with what a large one needs. */
export function pushOf(held: ReadonlySet<string>, since: number, globe: Globe): [dx: number, dy: number] {
  const pace = (since / 1000) * Math.min(620, globe.scaleAt(globe.radius) * globe.radius * 1.2);
  const sign = (less: string, more: string) => (held.has(less) ? 1 : 0) - (held.has(more) ? 1 : 0);
  return [sign("ArrowLeft", "ArrowRight") * pace, sign("ArrowUp", "ArrowDown") * pace];
}

/** After a push the planet goes on by itself, and slows down. */
export function swing(view: View, speed: { lat: number; lon: number }, since: number, slows: number): void {
  view.lon += speed.lon * since;
  view.lat = tilted(view.lat, speed.lat * since);
  const slower = Math.exp(-since / slows);
  speed.lon *= slower;
  speed.lat *= slower;
}

/** Turns the planet by so many pixels. Gives back how far that was, as angles. */
export function turnBy(globe: Globe, dx: number, dy: number): { lat: number; lon: number } {
  const { view, radius } = globe;
  const scale = globe.scaleAt(radius) * radius;
  const slower = 1 + Math.min(1, view.high) * 0.25;
  const lon = -dx / scale / Math.max(0.3, Math.cos(view.lat)) / slower;
  const lat = dy / scale / slower;
  view.lon += lon;
  view.lat = tilted(view.lat, lat);
  return { lat, lon };
}

/** Closer or further away, but not further than `most`, while the ground below the pointer stays below it. */
export function riseTo(globe: Globe, high: number, most: number, at: Hand | null): void {
  const before = at && globe.ground(at.x, at.y);
  globe.view.high = clamp(high, NEAREST, most);
  const after = before && globe.ground(at.x, at.y);
  // At a pole a step to the side is half a turn.
  if (!before || !after || Math.cos(globe.view.lat) < 0.2) return;
  const lon = Math.atan2(before[0], before[2]) - Math.atan2(after[0], after[2]);
  globe.view.lon += Math.atan2(Math.sin(lon), Math.cos(lon));
  globe.view.lat = tilted(globe.view.lat, Math.asin(clamp(before[1], -1, 1)) - Math.asin(clamp(after[1], -1, 1)));
}

/** Right above a cover, wherever it hangs or is on its way to. */
export function above({ crowd }: Globe, index: number): { lat: number; lon: number } {
  const [x, y, z] = crowd.goalOf(index).point;
  return { lat: clamp(Math.asin(clamp(y, -1, 1)), -STEEPEST, STEEPEST), lon: Math.atan2(x, z) };
}

/** So high that a cover is as tall as one likes to see it. */
export function closeTo(globe: Globe, room: Room, index: number): number {
  const { half, out } = globe.crowd.goalOf(index);
  if (out === 1) return closeUp(half * 2, globe, room).high;
  return clamp((half * 2 * globe.scaleAt(globe.view.high)) / wishedFor(globe, room) + out - 1, NEAREST, wholeFrom(globe, room));
}

/** Everything that goes over slowly from one state to the next, after so many milliseconds. True as long as something moves. */
export function settle(globe: Globe, { aside, down, dim, isShown }: { aside: number; down: number; dim: number; isShown: boolean }, since: number): boolean {
  let moves = false;
  const toward = (from: number, to: number, pace: number) => {
    const next = Math.abs(to - from) < 0.0008 ? to : from + (to - from) * (1 - Math.exp(-since / pace));
    if (next !== from) moves = true;
    return next;
  };
  globe.aside = toward(globe.aside, aside, 130);
  globe.down = toward(globe.down, down, 130);
  globe.dim = toward(globe.dim, dim, 160);
  globe.risen[1] = toward(globe.risen[1], isShown ? 1 : 0, 60);
  globe.risen[3] = toward(globe.risen[3], 0, 70);
  return moves;
}

/** After the covers have gathered, at least one should face us in the free part of the window. */
export function allOutOfSight(globe: Globe, room: Room): boolean {
  const { crowd, width, height } = globe;
  return crowd.isStill && !!crowd.found?.every((index) => {
    const { x, y, facing } = globe.spotOf(index);
    // A close cover can fill the window even when its center lies beyond the line.
    const half = globe.tallOf(index) / 2;
    return facing <= 0.05 || x + half * 0.75 <= 0 || x - half * 0.75 >= width - room.right || y + half <= room.top || y - half >= height - room.bottom;
  });
}
