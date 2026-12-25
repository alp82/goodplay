import { isRealWidth } from "../../core/pictures/address.ts";
import { pictureOf } from "../charts/picture-of.ts";
import { rectOf, takePressed } from "../wall/opening.ts";
import { readTurn, type Rect } from "./rect.ts";

/** The page with the cover, and the game's own page above it. */
export interface Lies {
  place: HTMLElement;
  game: HTMLElement;
}
export interface Flying {
  /** Whether it got there. Not when somebody turned round on the way. */
  done: Promise<boolean>;
  /** Ends it where it is, and says where that was: 0 is the place, 1 the game's page. */
  leaves: () => number;
}

const [TAKES, FADES] = [460, 200];
const EASE = "cubic-bezier(0.3, 0.7, 0.1, 1)";
/** When one page gives way to the other, on the way from the place to the game's page. */
const [PLACE_GOES, PAGE_COMES] = [[0.3, 0.8], [0.25, 0.85]] as const;
/** Without a cover that both have, the place comes from a little nearer. */
const NEARER = 1.06;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const isInSight = ({ left, top, width }: Rect) => left < innerWidth && left + width > 0 && top < innerHeight && top + width * (4 / 3) > 0;

/** The cover that was opened, on the page where it hangs. */
function openedOn(place: HTMLElement): { hangs: Rect; image: HTMLImageElement | null } | null {
  for (const one of place.querySelectorAll<HTMLElement>("[data-opened]")) {
    // On a planet a picture stands for it, and that leans as the cover does.
    const { offsetLeft: left, offsetTop: top, offsetWidth: width, style } = one;
    const hangs = one instanceof HTMLImageElement ? { left, top, width, turn: readTurn(style.rotate) } : rectOf(one.querySelector(".cover") ?? one);
    if (hangs && hangs.width > 0) return { hangs, image: one instanceof HTMLImageElement ? one : one.querySelector("img") };
  }
  return null;
}

/**
 * From a place to a game's page, or back: one zoom around the cover that both have. The browser moves two pictures of
 * what is there already, so it goes on evenly whatever else the page has to do. Null when nothing has to move.
 */
export function fly({ place, game }: Lies, to: 0 | 1, at: number | null): Flying | null {
  const from = at ?? 1 - to;
  if (isCalm()) return runs([fades(place, from, to, [0, 1], true), fades(game, from, to, [0, 1])], { from, to, takes: FADES }, () => {});
  const [opened, own, pressed] = [openedOn(place), game.querySelector(".game-cover .cover"), takePressed()];
  const [home, page] = [(to === 1 && pressed) || opened?.hangs, (to === 0 && pressed) || rectOf(own)];
  const both = home && page && isInSight(home) && isInSight(page) ? { home, page } : null;
  const poster = both && rises([own?.querySelector("img"), opened?.image], both, game);
  game.toggleAttribute("data-flies", poster !== null);
  const moves = [
    fades(place, from, to, PLACE_GOES, true),
    fades(game, from, to, PAGE_COMES),
    place.animate(both ? zooms(both, from, to) : comesNearer(from, to), { fill: "both" }),
    ...(both && poster ? [poster.animate(travels(both, from, to), { fill: "both" }), ...rowGoes(poster, from, to)] : []),
  ];
  return runs(moves, { from, to, takes: TAKES }, () => {
    poster?.remove();
    game.removeAttribute("data-flies");
  });
}

function runs(moves: Animation[], { from, to, takes }: { from: number; to: number; takes: number }, ends: () => void): Flying {
  const duration = Math.max(80, takes * Math.sqrt(Math.abs(to - from)));
  for (const move of moves) move.effect?.updateTiming({ duration, easing: takes === TAKES ? EASE : "ease" });
  const stop = () => {
    for (const move of moves) move.cancel();
    ends();
  };
  const done = Promise.all(moves.map(({ finished }) => finished)).then(() => (stop(), true), () => false);
  const leaves = () => {
    const where = mix(from, to, moves[0]?.effect?.getComputedTiming().progress ?? 1);
    stop();
    return where;
  };
  return { done, leaves };
}

/** One of the pages comes or goes while the way is between two marks. */
function fades(element: HTMLElement, from: number, to: number, [start, end]: readonly [number, number], isPlace = false): Animation {
  const seen = (p: number) => {
    const t = Math.min(1, Math.max(0, (p - start) / (end - start)));
    return isPlace ? 1 - t : t;
  };
  const marks = [from, ...[start, end].filter((mark) => (mark - from) * (mark - to) < 0).toSorted((a, b) => (to > from ? a - b : b - a)), to];
  return element.animate(marks.map((p) => ({ opacity: seen(p), offset: from === to ? null : (p - from) / (to - from) })), { fill: "both" });
}

interface Both {
  home: Rect;
  page: Rect;
}
const middle = ({ left, top, width }: Rect): [number, number] => [left + width / 2, top + width / 1.5];
const between = ({ home, page }: Both, p: number) => {
  const [[ax, ay], [bx, by]] = [middle(home), middle(page)];
  return { x: mix(ax, bx, p), y: mix(ay, by, p) };
};
/** The place as a whole, enlarged around the cover until that is as large as on the page. A cover that leans stands straight there. `pages.css` says that it grows from its upper left corner. */
const zooms = (both: Both, from: number, to: number): Keyframe[] =>
  [from, to].map((p) => {
    const [[hx, hy], { x, y }] = [middle(both.home), between(both, p)];
    return { transform: `translate(${x}px, ${y}px) rotate(${-both.home.turn * p}rad) scale(${mix(1, both.page.width / both.home.width, p)}) translate(${-hx}px, ${-hy}px)` };
  });
const travels = (both: Both, from: number, to: number): Keyframe[] =>
  [from, to].map((p) => {
    const { x, y } = between(both, p);
    const wide = widest(both);
    return { transform: `translate(${x - wide / 2}px, ${y - wide / 1.5}px) rotate(${both.home.turn * (1 - p)}rad) scale(${mix(both.home.width, both.page.width, p) / wide})` };
  });
const widest = ({ home, page }: Both) => Math.max(home.width, page.width);
const comesNearer = (from: number, to: number): Keyframe[] => {
  const [x, y] = [innerWidth / 2, innerHeight * 0.4];
  return [from, to].map((p) => ({ transform: `translate(${x}px, ${y}px) scale(${mix(1, NEARER, p)}) translate(${-x}px, ${-y}px)` }));
};

/** The cover above both pages, with the row that hangs beside it. */
function rises(images: (HTMLImageElement | null | undefined)[], both: Both, game: HTMLElement): HTMLElement | null {
  // The large one comes only with the page. Until then the one that somebody pressed goes on.
  const image = images.find((one) => one?.complete && isRealWidth(one.naturalWidth));
  if (!image) return null;
  const poster = Object.assign(document.createElement("div"), { className: "flying" });
  poster.setAttribute("aria-hidden", "true");
  poster.style.width = `${widest(both)}px`;
  const row = litRow(game, widest(both) / both.page.width);
  if (row) poster.append(row);
  poster.append(pictureOf(image, widest(both)));
  document.body.append(poster);
  return poster;
}
/** What a hand has lit flies along, and becomes the place. */
function litRow(game: HTMLElement, larger: number): HTMLElement | null {
  const lit = game.querySelector(".row-lit");
  if (!lit?.parentElement || getComputedStyle(lit).visibility !== "visible") return null;
  const row = lit.parentElement.cloneNode(true) as HTMLElement;
  row.querySelector(".row-breath")?.remove();
  row.dataset.lit = "";
  Object.assign(row.style, { transformOrigin: "var(--at) 0", scale: String(larger) });
  // Whatever has lit up by then goes on from there.
  const now = [...lit.querySelectorAll("img")].map((one) => getComputedStyle(one).opacity);
  for (const [k, one] of row.querySelectorAll("img").entries()) one.style.opacity = now[k] ?? "0";
  return row;
}
/** The place brings the same covers along, so the row is needed only until those are to be seen. */
const rowGoes = (poster: HTMLElement, from: number, to: number): Animation[] => [...poster.querySelectorAll<HTMLElement>(".row-lit")].map((row) => fades(row, from, to, [0.45, 0.95]));
