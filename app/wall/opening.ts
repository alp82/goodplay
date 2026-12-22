/**
 * The cover that was opened last flies to the game's page, and back to its
 * place when someone returns. Only one cover on a page may carry that name,
 * or the browser drops the whole transition. A game can stand in two lists of
 * a page, so the list counts too.
 */
let last: string | null = null;

const placeOf = (list: string, gameId: number) => `${list} ${gameId}`;

export function isLastOpened(list: string, gameId: number): boolean {
  return last === placeOf(list, gameId);
}

export function markOpened(cover: HTMLElement, list: string, gameId: number) {
  last = placeOf(list, gameId);
  for (const other of document.querySelectorAll("[data-opened]")) other.removeAttribute("data-opened");
  cover.setAttribute("data-opened", "true");
}
