import { flock, isCalm, type Perch } from "./flock.ts";

const visible = (box: DOMRect) => box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
const perchOf = (element: Element): Perch => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, w: width };
};
const coverIn = (game: HTMLElement) => game.querySelector(".cover") ?? game;
/** The very picture that hangs there, because that one can be painted at once. What gives an ending away stays below its birds. */
const imageIn = (game: HTMLElement): HTMLImageElement | null => (game.querySelector(".unveil:not([data-open])") ? null : game.querySelector("img"));
const gamesIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-game]")];

/** Which covers one sees, and where. */
export type Before = Map<number, { from: Perch; image: HTMLImageElement | null }>;
export function readWall(root: HTMLElement): Before {
  return new Map(gamesIn(root).flatMap((game) => {
    const id = Number(game.dataset.game);
    const cover = coverIn(game);
    const from = flock.whereIs(id) ?? perchOf(cover);
    return visible(cover.getBoundingClientRect()) ? [[id, { from, image: imageIn(game) }]] : [];
  }));
}

/** Another list hangs in the same place. Covers that stay travel, and new ones come up. */
export function rehang(root: HTMLElement, before: Before): void {
  if (isCalm()) return;
  let k = 0;
  const here = new Set(gamesIn(root).map((game) => Number(game.dataset.game)));
  for (const [id, { from, image }] of before) if (!here.has(id)) flock.leaves(id, from, image);
  for (const game of gamesIn(root)) {
    if (!visible(coverIn(game).getBoundingClientRect())) continue;
    const known = before.get(Number(game.dataset.game));
    if (known) land(game, known);
    else game.animate([{ opacity: 0, transform: "translateY(26px) scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: Math.min(260, k++ * 16), easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" });
  }
}

function land(game: HTMLElement, { image, from }: { image: HTMLImageElement | null; from: Perch }): void {
  if (!image) return;
  flock.send({ id: Number(game.dataset.game), image, from, goal: () => (game.isConnected ? perchOf(coverIn(game)) : null), onNear: () => (game.dataset.flies = "near"), onLand: () => delete game.dataset.flies });
  // Only now, because one that was on its way there already has just landed.
  game.dataset.flies = "";
}
