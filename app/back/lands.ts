import type { Flying, Lies } from "./flight.ts";
import { type Lands, landings, type Middle, type Seen } from "./landings.ts";
import { posterOf, reveal } from "./poster.ts";
import type { Rect } from "./rect.ts";
import { rectOf } from "../wall/opening.ts";

// The way between a game's page and the wall of the planet that it was opened from. The wall moves its own covers (`word-planet/landing.ts`), and here is what the page does meanwhile.

/** Milliseconds in which the words of the page leave, and in which they come, once the covers are on their way for so long. */
const [LEAVES, COMES, AFTER] = [130, 240, 270];
/** The line at the lower edge comes last, and goes at once. */
const [LINE_COMES, LINE_AFTER, LINE_GOES] = [420, 430, 160];
/** Up to so many covers beside its own one something is seen on a page where nobody does anything, and how much. */
const [BREATHES, BREATH] = [1.4, 0.14];
/** How bright a cover is there that a hand has lit, and how far one is from the next, in covers. */
const [LIT, NEXT] = [0.86, 1.075];

/** What the wall calls itself, as where a game was opened. One that somebody found by its name was opened elsewhere, and may hang anywhere. */
const WALL_LIST = "words";
const coverOf = (game: HTMLElement) => game.querySelector<HTMLElement>(".game-cover .cover");
/** Stands for the cover on a planet that somebody has opened (`planet/ghost.ts`). The wall has its own one, so nobody needs to see it. */
function takesGhost(place: HTMLElement): HTMLImageElement | null {
  const ghost = place.querySelector<HTMLImageElement>(".planet-ghost[data-opened]");
  if (ghost) ghost.style.visibility = "hidden";
  return ghost;
}
/** Who has scrolled down has the cover far above the window. Then it comes from right above the edge. */
const inReach = (page: Rect): Rect => ({ ...page, top: Math.max(page.top, page.width * -1.5) });

/** The wall of that place, when somebody stands before one. */
function wallOf(place: HTMLElement): Lands | null {
  const stage = place.querySelector(".word-planet");
  const wall = stage && landings.get(stage);
  return wall?.isNear ? wall : null;
}

/** With less movement one page only fades into the other, and the wall below has turned by then. */
export function turnsBelow({ place, game, list }: Lies): void {
  const [wall, page] = [wallOf(place), rectOf(coverOf(game))];
  if (!wall || !page) return;
  takesGhost(place);
  wall.waits({ page: inReach(page), isOwn: list === WALL_LIST });
}

/** `at` is how much of the game's page is there when somebody turns round on the way. Null when no wall stands there. */
export function lands({ place, game, list }: Lies, to: 0 | 1, at: number | null): Flying | null {
  const [wall, page] = [wallOf(place), rectOf(coverOf(game))];
  if (!wall || !page) return null;
  const ghost = takesGhost(place);
  const line = place.querySelector<HTMLElement>(".feel-line");
  const seen = { page: inReach(page), isOwn: list === WALL_LIST };
  const way = to === 0 ? comesHome(wall, seen, { game, line, at }) : opens(wall, seen, { game, line, at, ghost });
  const stop = () => {
    for (const move of way.moves) move.cancel();
    way.ends?.();
  };
  const done = Promise.all([way.landed, ...way.moves.map(({ finished }) => finished)]).then(([hasLanded]) => {
    if (!hasLanded) return false;
    stop();
    if (to === 1) wall.waits(seen);
    return true;
  }, () => false);
  return {
    done,
    leaves() {
      const there = Number(getComputedStyle(game).opacity);
      stop();
      return there;
    },
  };
}

interface Way {
  landed: Promise<boolean>;
  moves: Animation[];
  ends?: () => void;
}
interface On {
  game: HTMLElement;
  line: HTMLElement | null;
  at: number | null;
}
/** The words of the page go first and quickly, so that they never lie across the covers. */
function comesHome(wall: Lands, seen: Pick<Seen, "page" | "isOwn">, { game, line, at }: On): Way {
  const there = at ?? 1;
  const [light, isHidden] = [lightOf(game), there > 0.99];
  const moves = [game.animate({ opacity: [there, 0] }, { duration: LEAVES * Math.max(0.3, there), easing: "cubic-bezier(0.2, 0.5, 0.4, 1)", fill: "both" })];
  if (line) moves.push(line.animate({ opacity: [0, 1], translate: ["0 26px", "0 0"] }, { duration: LINE_COMES, delay: LINE_AFTER, easing: "cubic-bezier(0.2, 0.7, 0.2, 1)", fill: "both" }));
  return { landed: wall.goes("wall", { ...seen, light, isHidden }), moves };
}
/** The page comes once its cover has almost arrived. Until then a picture of it goes along above both. */
function opens(wall: Lands, seen: Pick<Seen, "page" | "isOwn">, { game, line, at, ghost }: On & { ghost: HTMLImageElement | null }): Way {
  const { width } = seen.page;
  const moves = [game.animate({ opacity: [at ?? 0, 1] }, { duration: COMES, delay: at ? 0 : AFTER, easing: "ease", fill: "both" })];
  if (line) moves.push(line.animate({ opacity: [1, 0], translate: ["0 0", "0 26px"] }, { duration: LINE_GOES, easing: "ease-in", fill: "both" }));
  const poster = seen.isOwn ? posterOf([coverOf(game)?.querySelector("img"), ghost], width) : null;
  const dark = { ...seen, light: () => 0, isHidden: false };
  if (!poster) return { landed: wall.goes("page", dark), moves };
  game.dataset.flies = "";
  moves.push(poster.animate({ opacity: [0, 1] }, { duration: 90, delay: AFTER - 110, fill: "both" }));
  moves.push(...reveal(poster, at ?? 0, 1, { duration: COMES, delay: at ? 0 : AFTER - 110, easing: "ease" }));
  const onCover = ({ x, y, size, turn }: Middle) => void (poster.style.transform = `translate(${x - width / 2}px, ${y - width / 1.5}px) rotate(${turn}rad) scale(${size / width})`);
  return {
    landed: wall.goes("page", { ...dark, onCover }), moves,
    ends: () => {
      poster.remove();
      delete game.dataset.flies;
    },
  };
}

/** How bright the covers beside its own one are on the page at this moment. What a hand has lit stays lit until the page is gone. */
function lightOf(game: HTMLElement): Seen["light"] {
  const row = game.querySelector<HTMLElement>(".row");
  const lit = row?.querySelector<HTMLElement>(".row-lit");
  if (!row || !lit || getComputedStyle(lit).visibility !== "visible") return (away) => (away < BREATHES ? BREATH : 0);
  const images = [...lit.querySelectorAll<HTMLElement>("img")].map((image) => ({ image, away: Math.abs(Number(image.style.getPropertyValue("--x"))) / NEXT, seen: Number(getComputedStyle(image).opacity) }));
  row.dataset.lit = "";
  for (const { image, seen } of images) image.style.opacity = String(seen);
  const bright = images.filter(({ image }) => image.closest(".row-bright"));
  return (away) => LIT * Math.max(0, ...bright.filter((one) => Math.abs(one.away - away) < 0.5).map(({ seen }) => seen));
}
