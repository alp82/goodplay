import { PICTURES } from "../../core/pictures/address.ts";
import type { Beside } from "./from.ts";
import { ROOT } from "../../core/language.ts";

/** So many neighbours on each side reach over the widest window. */
const EACH_SIDE = 6;
/** From the middle of a cover to the next, on a wall. */
const APART = 1.064;

const tidy = (text: string | null | undefined): string => (text ?? "").replace(/\s+/g, " ").trim();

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
  const all = [...list.querySelectorAll<HTMLElement>(`a[href^="${ROOT}/game/"]`)].filter((one) => one === link || (one.querySelector(".cover") !== null && !isVeiled(one)));
  const own = all.indexOf(link as HTMLElement);
  return all.flatMap((one, at) => {
    const image = imageOf(one);
    return at === own || Math.abs(at - own) > EACH_SIDE || !image ? [] : { image, x: (at - own) * APART, y: 0, w: 1 };
  });
}
const isVeiled = (link: Element) => link.closest("[data-game]")?.querySelector(":scope > .unveil:not([data-open])") != null;
/** One whose picture didn't come has none here either. */
const imageOf = (link: Element) => new RegExp(`${PICTURES}/\\w+/(\\w+)\\.jpg`).exec(link.querySelector("img")?.src ?? "")?.[1];
