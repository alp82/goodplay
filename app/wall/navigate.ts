import { type Direction, nextBox } from "./move.ts";

const KEYS: Record<string, Direction> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };

export function moveByKey(event: KeyboardEvent, wall: HTMLElement) {
  const direction = KEYS[event.key];
  if (!direction || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
  // At the edge of the wall the key does what it always does: it scrolls.
  if (move(wall, direction)) event.preventDefault();
}

/** Moves the focus to the next cover, and says whether there was one. */
export function move(wall: HTMLElement, direction: Direction): boolean {
  return moveAmong([...wall.querySelectorAll<HTMLElement>(".tile")], direction);
}

/** Where a controller can go: every cover, and whatever else a page marks with `data-stop`. */
export const STOPS = ".tile, [data-stop]";

/**
 * Moves the focus over the whole page, for a controller. The hand of cards
 * lies over the covers, so one gets out of it upwards and never into it: it
 * has buttons of its own.
 */
export function moveOnPage(direction: Direction): boolean {
  const hand = document.activeElement?.closest(".hand");
  const inHand = hand && (direction === "left" || direction === "right");
  const stops = [...(inHand ? hand : document).querySelectorAll<HTMLElement>(STOPS)];
  return moveAmong(stops.filter((stop) => stop === document.activeElement || (stop.getClientRects().length > 0 && (inHand || !stop.closest(".hand")))), direction);
}

function moveAmong(places: HTMLElement[], direction: Direction): boolean {
  const at = places.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? null : nextBox(places.map((place) => place.getBoundingClientRect()), at, direction);
  if (next === null) return false;
  places[next]!.focus({ preventScroll: true });
  places[next]!.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}
