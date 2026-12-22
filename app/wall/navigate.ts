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
  const tiles = [...wall.querySelectorAll<HTMLElement>(".tile")];
  const at = tiles.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? null : nextBox(tiles.map((tile) => tile.getBoundingClientRect()), at, direction);
  if (next === null) return false;
  tiles[next]!.focus({ preventScroll: true });
  tiles[next]!.scrollIntoView({ block: "nearest", inline: "nearest" });
  return true;
}
