/**
 * The cover that was opened last flies to the game's page, and back to its
 * place when someone returns. Only one cover on a page may carry that name,
 * or the browser drops the whole transition.
 */
let last: number | null = null;

export function isLastOpened(gameId: number): boolean {
  return last === gameId;
}

export function markOpened(link: HTMLElement, gameId: number) {
  last = gameId;
  for (const other of document.querySelectorAll("[data-opened]")) other.removeAttribute("data-opened");
  link.setAttribute("data-opened", "true");
}
