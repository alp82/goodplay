import { type Box, type Direction, nextBox } from "./move.ts";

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
  const at = document.activeElement;
  const hand = at?.closest(".hand");
  if (hand && (direction === "left" || direction === "right")) return moveAmong([...hand.querySelectorAll<HTMLElement>(STOPS)], direction);
  const stops = [...document.querySelectorAll<HTMLElement>(STOPS)].filter((stop) => stop === at || (!stop.closest(".hand") && stop.getClientRects().length > 0));
  // Of a cover below the cards only what looks out above them counts.
  const edge = hand ? at!.getBoundingClientRect().top : Infinity;
  return moveAmong(stops, direction, ({ left, top, right, bottom }) => ({ left, top, right, bottom: top < edge ? Math.min(bottom, edge) : bottom }));
}

function moveAmong(places: HTMLElement[], direction: Direction, seen: (box: DOMRect) => Box = (box) => box): boolean {
  const at = places.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? null : nextBox(places.map((place, index) => (index === at ? place.getBoundingClientRect() : seen(place.getBoundingClientRect()))), at, direction);
  if (next === null) return false;
  places[next]!.focus({ preventScroll: true });
  places[next]!.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}
