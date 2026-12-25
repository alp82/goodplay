import type { Hanging } from "./spot.ts";

/** Stands for the cover that somebody opened on a planet, or comes back to. The browser only moves elements, and a planet is one picture. */
export function hang(ghost: HTMLImageElement, { image, left, top, width, turn = 0 }: Hanging & { turn?: number }): void {
  Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, rotate: `${turn}rad`, visibility: "visible", opacity: "1" });
  ghost.src = image;
  ghost.dataset.opened = "true";
}

/** The planet has drawn its own cover there by now. */
export async function letGo(ghost: HTMLImageElement): Promise<void> {
  if (ghost.style.visibility !== "visible") return;
  const fades = ghost.animate({ opacity: [1, 0] }, { duration: 220, fill: "forwards" });
  if (!(await fades.finished.then(() => true, () => false))) return;
  ghost.style.visibility = "hidden";
  fades.cancel();
}
