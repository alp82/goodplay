import { PICTURES } from "../../core/pictures/address.ts";

/** A cover beside the one that was opened. Everything is measured in widths of that one, from its middle. */
export interface Beside {
  /** The picture's id. */
  image: string;
  x: number;
  y: number;
  w: number;
  /** How much more it leans, as an angle. */
  turn?: number;
}
/** Where somebody opened a game. It is kept with the page's own entry in the history of the tab: it survives a reload, and no server hears of it. */
export interface From {
  /** That page's entry in the history, as `keyOf` names it. */
  at: string;
  /** Its address, for whoever opens it in another tab. */
  path: string;
  /** What that place calls itself. "" is all of the planet, where only the part that the game hangs in has a name. */
  name: string;
  /** The list there that the cover hangs in, because a game can hang in two. */
  list: string;
  beside: Beside[];
}

/** Reads it back. The browser keeps whatever an older version of the site wrote there. */
export function fromOf(state: unknown): From | null {
  const from = (state as { from?: Partial<From> } | null)?.from;
  return from && typeof from.at === "string" && typeof from.path === "string" && typeof from.name === "string" && Array.isArray(from.beside) ? (from as From) : null;
}

/** Whether that place is the planet of all games, with everything on it. The game's page shows a piece of the same one. */
export const isWhole = (from: From | null): boolean => from?.name === "";

/** Marks a way from a game's page to the place where that game hangs. */
export const HOME = { home: true };
export const isHome = (state: unknown): boolean => (state as Partial<typeof HOME> | null)?.home === true;

/** So many neighbours on each side reach over the widest window. */
const EACH_SIDE = 6;
/** From the middle of a cover to the next, on a wall. */
const APART = 1.064;

const tidy = (text: string | null | undefined): string => (text ?? "").replace(/\s+/g, " ").trim();

/** Where a cover hangs in the window, by its middle. */
export interface Hung {
  x: number;
  y: number;
  w: number;
  turn?: number | undefined;
}
/** So far to the sides and up or down a cover is still a neighbour, in widths of the one in the middle. */
const [WIDE, HIGH] = [7, 1.6];

/** How the others hang around one that will stand straight. */
export function besideOf(own: Hung, others: Iterable<Hung & { image: string | null | undefined }>): Beside[] {
  const [c, s] = [Math.cos(own.turn ?? 0), Math.sin(own.turn ?? 0)];
  return [...others].flatMap(({ image, x, y, w, turn = 0 }) => {
    const [dx, dy] = [(x - own.x) / own.w, (y - own.y) / own.w];
    const at = { x: round(dx * c + dy * s), y: round(dy * c - dx * s) };
    if (!image || Math.abs(at.x) > WIDE || Math.abs(at.y) > HIGH || Math.hypot(at.x, at.y) < 0.5) return [];
    return [{ image, ...at, w: round(w / own.w), turn: round(turn - (own.turn ?? 0)) }];
  }).toSorted((a, b) => Math.hypot(a.x, a.y * 2) - Math.hypot(b.x, b.y * 2)).slice(0, MOST);
}
const round = (value: number) => Math.round(value * 1e3) / 1e3;
/** Each is a picture for the page to show. */
const MOST = 16;

/** What a place calls itself: the nearest part of the page that says so, or else its headline. The search in the header stands on no page, and belongs to the one that is there. */
export function nameAt(element: Element): string {
  const page = element.closest(".page") ?? document.querySelector(".page:not([data-lies])");
  const said = (element.closest<HTMLElement>("[data-place]") ?? page?.querySelector<HTMLElement>("[data-place]"))?.dataset.place;
  return said ?? (tidy(page?.querySelector("h1")?.textContent) || "GoodPlay");
}

/** The covers before and after it in its list, or in several that are one, in the order in which they are read. What a veil hides stays hidden here, too. */
export function besideOnWall(link: Element): Beside[] {
  const list = link.closest("[data-one-row]") ?? link.closest("ul, ol");
  if (!list) return [];
  const all = [...list.querySelectorAll<HTMLElement>('a[href^="/game/"]')].filter((one) => one === link || (one.querySelector(".cover") !== null && !isVeiled(one)));
  const own = all.indexOf(link as HTMLElement);
  return all.flatMap((one, at) => {
    const image = imageOf(one);
    return at === own || Math.abs(at - own) > EACH_SIDE || !image ? [] : { image, x: (at - own) * APART, y: 0, w: 1 };
  });
}
const isVeiled = (link: Element) => link.closest("[data-game]")?.querySelector(":scope > .unveil:not([data-open])") != null;
/** One whose picture didn't come has none here either. */
const imageOf = (link: Element) => new RegExp(`${PICTURES}/\\w+/(\\w+)\\.jpg`).exec(link.querySelector("img")?.src ?? "")?.[1];
