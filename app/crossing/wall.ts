import { flock, isCalm, type Perch } from "./flock.ts";
import { planetLeft, real, wallLeft } from "./left.ts";
import { putAway } from "./planet.ts";

/** So many covers fly at once. The others come up where they hang. */
const MOST = 46;

const visible = (box: DOMRect) => box.width > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
const perchOf = (element: Element): Perch => {
  const { left, top, width, height } = element.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, w: width };
};
const coverIn = (game: HTMLElement) => game.querySelector(".cover") ?? game;
/** The very picture that hangs there, because that one can be painted at once. What gives an ending away stays below its birds. */
const imageIn = (game: HTMLElement): string | null => {
  if (game.querySelector(".unveil:not([data-open])")) return null;
  const image = game.querySelector("img");
  return image?.currentSrc || image?.src || null;
};
const gamesIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-game]")];

function land(game: HTMLElement, { image, element, from, wait = 0 }: { image: string | null; element: HTMLImageElement | null; from: Perch; wait?: number }): void {
  game.dataset.flies = "";
  flock.send({ id: Number(game.dataset.game), image, element, from, wait, goal: () => (game.isConnected ? perchOf(coverIn(game)) : null), onNear: () => (game.dataset.flies = "near"), onLand: () => delete game.dataset.flies });
}

/** The page with the grid has come from a planet: its covers leave their places there and hang themselves here. */
export function hangFromPlanet(root: HTMLElement, placeOf: (id: number) => number | null): void {
  const left = planetLeft.take();
  if (!left || isCalm()) return;
  const all = gamesIn(root).filter((game) => visible(coverIn(game).getBoundingClientRect())).slice(0, MOST);
  for (const [k, game] of all.entries()) {
    const place = placeOf(Number(game.dataset.game));
    const from = place === null ? null : real(left.of(place));
    land(game, { image: imageIn(game), element: game.querySelector("img"), from: from ?? { x: left.disc.x, y: Math.min(innerHeight, left.disc.y), w: 20, isHidden: true }, wait: Math.min(260, k * 14) });
  }
  putAway(left);
}

/** The grid goes. Whoever comes next takes its covers from here. */
export function keepWall(root: HTMLElement, placeOf: (id: number) => number | null): void {
  const games = gamesIn(root).flatMap((game) => {
    const cover = coverIn(game);
    const image = imageIn(game);
    if (!image || !visible(cover.getBoundingClientRect())) return [];
    return [{ id: Number(game.dataset.game), place: placeOf(Number(game.dataset.game)) ?? -1, image, element: game.querySelector("img"), from: flock.whereIs(Number(game.dataset.game)) ?? perchOf(cover) }];
  });
  wallLeft.keep({ games: games.slice(0, MOST) });
}

/** Another list hangs in the same place. Covers that stay travel, and new ones come up. */
export type Before = Map<number, { from: Perch; image: string | null; element: HTMLImageElement | null }>;
export function readWall(root: HTMLElement): Before {
  return new Map(gamesIn(root).flatMap((game) => {
    const id = Number(game.dataset.game);
    const cover = coverIn(game);
    const from = flock.whereIs(id) ?? perchOf(cover);
    return visible(cover.getBoundingClientRect()) ? [[id, { from, image: imageIn(game), element: game.querySelector("img") }]] : [];
  }));
}
export function rehang(root: HTMLElement, before: Before): void {
  if (isCalm()) return;
  let k = 0;
  const here = new Set(gamesIn(root).map((game) => Number(game.dataset.game)));
  for (const [id, one] of before) if (!here.has(id) && !root.querySelector(`[data-out="${id}"]`)) flock.leaves(one, 0);
  for (const game of gamesIn(root)) {
    if (!visible(coverIn(game).getBoundingClientRect())) continue;
    const known = before.get(Number(game.dataset.game));
    if (known) land(game, known);
    else game.animate([{ opacity: 0, transform: "translateY(26px) scale(0.94)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: Math.min(260, k++ * 16), easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" });
  }
}
