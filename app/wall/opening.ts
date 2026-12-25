import type { Rect } from "../back/rect.ts";

/**
 * The cover that was opened last flies to the game's page, and back to its
 * place when someone returns. A game can stand in two lists of a page, so the
 * list counts too.
 */
let last: string | null = null;
/** Where it was when somebody pressed it. A hand or a dialog may have held it, and that is over by the time it flies. */
let pressed: Rect | null = null;

const placeOf = (list: string, gameId: number) => `${list} ${gameId}`;

export function isLastOpened(list: string, gameId: number): boolean {
  return last === placeOf(list, gameId);
}

/** After a reload only the game's page still knows where its cover hung. */
export function rememberOpened(list: string, gameId: number): void {
  last = placeOf(list, gameId);
}

/** Said once, for the flight that follows. */
export function takePressed(): Rect | null {
  const at = pressed;
  pressed = null;
  return at;
}

export function markOpened(cover: HTMLElement | null, { list, gameId, from = cover }: { list: string; gameId: number; from?: HTMLElement | null }) {
  last = cover && placeOf(list, gameId);
  pressed = rectOf(from?.querySelector(".cover") ?? from ?? null);
  for (const other of document.querySelectorAll("[data-opened]")) other.removeAttribute("data-opened");
  cover?.setAttribute("data-opened", "true");
}

/** A cover on a game's page that leads home, where it isn't the one at the top. */
export function fliesFrom(cover: HTMLElement | null): void {
  pressed = rectOf(cover);
}

/** The same for a cover on a planet. A picture is hung in its place (`planet/ghost.ts`). */
export function takesOpened(list: string, gameId: number): void {
  markOpened(null, { list, gameId });
  rememberOpened(list, gameId);
}

/** Where an element is in the window, or null for one that can't be seen. */
export function rectOf(element: Element | null): Rect | null {
  const { left, top, width } = element?.getBoundingClientRect() ?? { left: 0, top: 0, width: 0 };
  return width > 0 ? { left, top, width, turn: 0 } : null;
}
