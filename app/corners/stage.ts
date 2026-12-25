import { useSyncExternalStore } from "react";
import { type By, heldNow, hold, isCoarse, letGo, overNow, type Sayable } from "./held.ts";

/*
 * The covers of both planets. A planet is one picture, so each cover whose
 * corners show something gets an element that lies on it in every frame.
 */

/** A cover of a planet, by its middle and as it is drawn. */
export interface Spot extends Sayable {
  x: number;
  y: number;
  w: number;
  turn: number;
}
/** What a planet says about the picture that it has just drawn. Covers that would give a story away are never among them. */
export interface Stage {
  /** The element that hears the hands. */
  hears: HTMLElement;
  /** The cover under the mouse or the keys, when it is so near that a press opens its game. */
  meant: Spot | null;
  isByKeys: boolean;
  /** Where the covers are that somebody has said something about, or all that a finger can say something about. */
  spots: () => Spot[];
  /** So low the signs may stand below this cover. */
  floorFor: (spot: Spot) => number;
}

/** Smaller covers show nothing, and those below the second one only what was said. The styles have the same steps. */
export const [SHOWS, HEARS] = [64, 96];
/** Milliseconds until a cover that is meant shows its signs, and until it lets go of them. */
const [RESTS, LEAVES] = [60, 140];

let now: Stage | null = null;
/** Below another page a planet waits, and hears nothing. */
export const stageNow = () => (now?.hears.isConnected && !now.hears.closest("[data-lies]") ? now : null);

/** The covers that have an element now, by game and by how often that game is there. */
export interface Seen {
  key: string;
  game: Sayable;
}
let seen: Seen[] = [];
let known = "";
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
const none: Seen[] = [];
export const useSeen = () => useSyncExternalStore(subscribe, () => seen, () => none);

/** What lies on each of them, with the corners in it. */
const elements = new Map<string, HTMLElement>();
/** Notes one, and gives what forgets it. */
export function lies(key: string, element: HTMLElement): () => void {
  elements.set(key, element);
  const spot = spots.get(key);
  if (spot) place(element, spot);
  return () => void elements.delete(key);
}
let spots = new Map<string, Spot>();

/** A press holds the signs while the planet does something else. */
let isPressed = false;
export const press = (is: boolean) => void (isPressed = is);

function place(element: HTMLElement, spot: Spot): void {
  const { x, y, w, turn } = spot;
  element.style.width = `${w}px`;
  element.style.transform = `translate(${x - w / 2}px, ${y - w / 1.5}px) rotate(${turn}rad)`;
  // The foot of a large cover may lie below the line. Its signs stay in sight.
  const lift = Math.min(Math.max(0, y + w / 1.5 - (now?.floorFor(spot) ?? Infinity)), w * 0.9);
  element.style.setProperty("--lift", `${Math.round(lift)}px`);
  // And one that comes very near is wider than a phone.
  const isWide = w > innerWidth / 2;
  for (const [side, out] of [["--from-left", w / 2 - x], ["--from-right", x + w / 2 - innerWidth]] as const) element.style.setProperty(side, `${isWide ? Math.round(Math.min(Math.max(0, out), w / 2)) : 0}px`);
}

/** The corners of a cover, once around. */
const AROUND = [[-1, -1], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const;
/** The cover that is meant lies above its neighbors, so what they show ends at its edge. */
function without(spot: Spot, over: Spot): string {
  const apart = (spot.w + over.w) / 2;
  if (Math.abs(spot.x - over.x) > apart || Math.abs(spot.y - over.y) > apart / 0.75) return "";
  const [c, s] = [Math.cos(spot.turn), Math.sin(spot.turn)];
  const [oc, os] = [Math.cos(over.turn), Math.sin(over.turn)];
  const corners = AROUND.map(([across, along]) => {
    const [ax, ay] = [(across * over.w) / 2, (along * over.w) / 1.5];
    const [dx, dy] = [over.x + ax * oc - ay * os - spot.x, over.y + ax * os + ay * oc - spot.y];
    return `${(dx * c + dy * s + spot.w / 2).toFixed(1)}px ${(dy * c - dx * s + spot.w / 1.5).toFixed(1)}px`;
  });
  return `polygon(evenodd, -40px -40px, calc(100% + 40px) -40px, calc(100% + 40px) calc(100% + 40px), -40px calc(100% + 40px), -40px -40px, ${corners.join(", ")}, -40px -40px)`;
}

/** Lays each element on its cover. */
function draw(meant: Spot | null): void {
  for (const [key, spot] of spots) {
    const element = elements.get(key);
    if (!element) continue;
    place(element, spot);
    element.style.clipPath = meant && spot !== meant ? without(spot, meant) : "";
  }
}

/** After each picture that a planet draws. */
export function onStage(next: Stage): void {
  now = next;
  const { meant } = next;
  const isHeard = meant !== null && meant.w >= HEARS;
  const own = new Map<string, Spot>();
  const put = (spot: Spot) => {
    let k = 0;
    while (own.has(`${spot.id}:${k}`)) k += 1;
    own.set(`${spot.id}:${k}`, spot);
  };
  if (isHeard) put(meant);
  // Near the sky the same game can hang more than once.
  for (const spot of next.spots()) if (spot.w >= SHOWS && !(isHeard && spot.id === meant.id && Math.hypot(spot.x - meant.x, spot.y - meant.y) < meant.w * 0.6)) put(spot);
  const holder = heldNow()?.box.parentElement;
  const kept = [...elements].find(([, element]) => element === holder)?.[0];
  // What is held keeps its signs while nothing else says where it is.
  const before = kept && spots.get(kept);
  if (kept && before && !own.has(kept)) own.set(kept, before);
  spots = own;
  // The name of a cover may arrive later than the cover.
  const keys = [...own].map(([key, { name }]) => `${key} ${name}`).join();
  if (keys !== known) {
    known = keys;
    seen = [...own].map(([key, { id, name }]) => ({ key, game: { id, name } }));
    for (const listener of listeners) listener();
  }
  draw(isHeard ? meant : null);
  holds(isHeard ? meant : null, kept);
}
/** The planet has gone, or shows something else. */
export function offStage(hears: HTMLElement): void {
  if (now?.hears !== hears) return;
  [now, seen, known, spots] = [null, [], "", new Map()];
  letGo();
  for (const listener of listeners) listener();
}

let [meantId, since, lostAt] = [0, 0, 0];
/** Which of them is held now. */
function holds(meant: Spot | null, kept: string | undefined): void {
  const at = performance.now();
  const isStuck = isPressed || overNow() !== null;
  if (now && meant && (now.isByKeys || !isCoarse())) {
    lostAt = 0;
    return comes(meant, now.isByKeys ? "keys" : "mouse", isStuck, at);
  }
  meantId = 0;
  if (!kept || heldNow()?.by === "finger") return;
  lostAt ||= at;
  if (at - lostAt > LEAVES && !isStuck) letGo();
}
/** A hand that is on a sign keeps its cover, and one that only crosses the planet opens none. */
function comes({ id }: Spot, by: By, isStuck: boolean, at: number): void {
  if (meantId !== id) [meantId, since] = [id, at];
  const held = heldNow();
  const box = elements.get(`${id}:0`)?.querySelector<HTMLElement>(".corners");
  const isRipe = by === "keys" || held !== null || at - since > RESTS;
  if (box && isRipe && !(isStuck && held && held.game.id !== id)) hold(box, by);
}
