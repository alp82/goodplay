import type { View } from "./camera.ts";

export const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** How near one comes to the ground, in radii of the planet. The furthest away is where all of it is in sight. */
export const NEAREST = 0.15;
/** Nobody turns the planet upside down. A flight leads to the games at its poles, too, but hands don't, because there is little to see. */
export const STEEPEST = 1.56;
const STEEPEST_BY_HAND = 1.2;

export interface Flight {
  from: View;
  to: View;
  at: number;
  takes: number;
  /** How much higher it goes on the way. */
  over: number;
}

/** What hands do to the latitude. Whoever a flight has brought to a pole can always leave. */
export function tilted(lat: number, by: number): number {
  const most = Math.max(STEEPEST_BY_HAND, Math.abs(lat));
  return clamp(lat + by, -most, most);
}

/** The short way round. */
const between = (from: number, to: number): number => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export function flightTo(from: View, to: View, now: number): Flight {
  const lon = from.lon + between(from.lon, to.lon);
  const far = Math.hypot(lon - from.lon, to.lat - from.lat);
  return { from: { ...from }, to: { ...to, lon }, at: now, takes: 620 + Math.min(1100, far * 620), over: Math.min(1.1, far * 0.55) };
}

/** Where a flight is now. It takes off and lands slowly. */
export function flying({ from, to, at, takes, over }: Flight, now: number): { view: View; isOver: boolean } {
  const t = clamp((now - at) / takes, 0, 1);
  const e = t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2;
  const mix = (a: number, b: number) => a + (b - a) * e;
  return {
    view: { lat: mix(from.lat, to.lat), lon: mix(from.lon, to.lon), high: Math.exp(mix(Math.log(from.high), Math.log(to.high))) + Math.sin(Math.PI * e) ** 2 * over },
    isOver: t === 1,
  };
}

/** Where a flight ends, or the wheel leads, as long as that is somewhere else than here. */
export function headingOf(flight: Flight | null, aim: number | null, view: View): View | null {
  if (flight) return flight.to;
  return aim !== null && Math.abs(Math.log(aim / view.high)) > 0.12 ? { ...view, high: aim } : null;
}

/** What the hands do: turning by pushing, letting go with a swing, two fingers for the height. */
export interface Hand {
  x: number;
  y: number;
}

export function apart(fingers: Map<number, Hand>): number {
  const [a, b] = [...fingers.values()];
  return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
}

/** What somebody hears who listens to the pilot. */
export interface Told {
  /** The cover that is pointed at, or the one in the middle when one is close. -1 for none. */
  onShow: (index: number) => void;
  /** Somebody wants to see this game's page. */
  onOpen: (index: number) => void;
  /** Somebody steers: turns, flies, or comes closer. */
  onSteer: () => void;
  /** Whether something of the page lies over the planet. Then the wheel moves the page. */
  isCovered: () => boolean;
  /** Two fingers move apart by so many pixels. True when that has moved the page and not the planet. */
  onSpread: (by: number) => boolean;
  /** The server has another map by now, so this planet gets no more pictures. */
  onOther: () => void;
}

/** The part of the stage that nothing else covers, in pixels from its edges. */
export interface Room {
  top: number;
  right: number;
  bottom: number;
  /** Where little is free, the name of the game in the middle needs its own room below it. */
  name: number;
}

/** A phone has other proportions. The styles change at the same width. */
export const NARROW = 700;
/** How much one sees from top to bottom, as the tangent of half an angle. */
export const HALF = Math.tan((17 * Math.PI) / 180);

/** How much of what is free the whole planet fills. The rest is its glow. */
const FILLS = 0.95;

/** From how high one sees all of the planet, as large as it fits. Nobody goes further away. */
export function wholeFrom({ width, height }: { width: number; height: number }, { top, right, bottom, name }: Room): number {
  const radius = (Math.max(80, Math.min(width - right, height - top - bottom - name)) / 2) * FILLS;
  return Math.max(1.2, Math.sqrt((height / 2 / HALF / radius) ** 2 + 1.008) - 1);
}

/** How far the planet hangs from the middle of the stage, in shares of its width and height, so that it is in the middle of what is free. */
export const middleOf = (width: number, height: number, { top, right, bottom, name }: Room): { aside: number; down: number } => ({ aside: -right / 2 / width, down: (top - bottom - name) / 2 / height });

/** How tall one likes to see a cover, in pixels. */
export function wishedFor({ width, height }: { width: number; height: number }, { top, bottom, name }: Room): number {
  const isPhone = width < NARROW;
  return Math.min(isPhone ? 250 : 340, (height - bottom - top - name) * (isPhone ? 0.62 : 0.5));
}

/** From how high a cover is so tall, and how many pixels that is. `tall` is its height as an angle. */
export function closeUp(tall: number, size: { width: number; height: number }, room: Room): { high: number; pixels: number } {
  const { height } = size;
  const high = clamp(((height / 2 / HALF) * tall) / wishedFor(size, room), NEAREST, 0.5);
  return { high, pixels: ((height / 2 / HALF) * tall) / high };
}
