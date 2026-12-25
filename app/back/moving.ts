import { letGo } from "../corners/held.ts";
import type { Pile } from "./lying.ts";
import type { Flying, Lies } from "./flight.ts";

/** How a page was left. */
export interface Left {
  scroll: number;
  /** How far below the upper edge of the document a page begins. */
  down: number;
  /** How much of the document follows below a page, such as the footer. Somebody can stand as far down as that. */
  under: number;
  wide: number;
  high: number;
  /** Where the keyboard was. */
  focused: Element | null;
}

/** What scrolls in a page that is held in a frame. */
const insideOf = (page: HTMLElement) => page.firstElementChild as HTMLElement;
const pageOf = (id: number | undefined): HTMLElement | null => (id === undefined ? null : document.querySelector(`.page[data-page="${id}"]`));

/** Milliseconds after which the flight is brought at the latest. */
const SOON = 1_500;

/**
 * Two pages at once: one of them is the document, and the other one is held in a frame as large as the window, as far
 * down as somebody was. In that frame it can sleep, or move as a whole.
 */
export class Moving {
  readonly #onLand: (id: number) => void;
  readonly #framed = new WeakMap<HTMLElement, Left>();
  #flights: typeof import("./flight.ts") | null = null;
  #now: Flying | null = null;
  /** Holds the place of a page in the document while that is in its frame. */
  #stands: HTMLElement | null = null;
  /** Which pages in frames still have to go down to where they were. */
  readonly #scrolls = new Map<HTMLElement, number>();
  /** The browser itself has shown the way back already, as below a finger that swipes. */
  #wasShown = false;
  readonly #hears = (event: PopStateEvent) => void (this.#wasShown = event.hasUAVisualTransition === true);

  constructor(onLand: (id: number) => void) {
    this.#onLand = onLand;
  }

  /** No page waits for it. Until it is there, or when it doesn't come, one page takes the place of the other. */
  prepares(): void {
    const bring = () => void import("./flight.ts").then((module) => (this.#flights = module), () => {});
    if ("requestIdleCallback" in globalThis) requestIdleCallback(bring, { timeout: SOON });
    else setTimeout(bring, SOON);
    addEventListener("popstate", this.#hears, { capture: true });
    // From the beginning, because a new part of the document would make the browser look at all others again.
    this.#stands = Object.assign(document.createElement("div"), { className: "page-stands" });
    document.body.append(this.#stands);
  }
  /**
   * Everything is asked before anything changes. Each question after a change makes the browser go through both pages
   * once more, and four of those are a picture that comes too late.
   */
  leaves(): Left {
    const { clientWidth, clientHeight, scrollHeight } = document.documentElement;
    const awake = document.querySelector<HTMLElement>(".page:not([data-lies])");
    const { top = 0, bottom = 0 } = awake?.getBoundingClientRect() ?? {};
    const { down, under } = (awake && this.#framed.get(awake)) ?? { down: top + scrollY, under: scrollHeight - bottom - scrollY };
    return { scroll: scrollY, down, under, wide: clientWidth, high: clientHeight, focused: document.activeElement };
  }
  stays({ scroll }: Left): void {
    queueMicrotask(() => scrollTo({ top: scroll, behavior: "instant" }));
  }

  turns(pile: Pile, before: Pile, left: Left): void {
    const [last, next, below] = [pageOf(before.now.id), pageOf(pile.now.id), pageOf(pile.below?.id)];
    const at = this.#now?.leaves() ?? null;
    this.#now = null;
    // What was held there would hear the keys for its game here.
    letGo();
    if (last && next && last === below) {
      this.letsGo();
      this.#holds(last, left);
      setIds(last, false);
      if (this.#framed.has(next)) this.#letsLoose(next);
      if (pile.now.comes) comesInParts(next);
      // Where the router scrolls to is decided by then.
      return queueMicrotask(() => {
        this.#goesDown();
        this.#flies({ place: last, game: next }, 1, at, () => (last.dataset.sleeps = ""));
      });
    }
    if (last && next && pile.leaves?.id === before.now.id) return this.#goesHome({ place: next, game: last }, left, at);
    this.letsGo();
  }
  #goesHome({ place, game }: Lies, left: Left, at: number | null): void {
    const was = this.#framed.get(place);
    this.#holds(game, left);
    setIds(place, true);
    delete place.dataset.sleeps;
    const land = () => {
      this.#letsLoose(place);
      this.#onLand(Number(game.dataset.page));
    };
    queueMicrotask(() => {
      if (was) this.#standsFor(place, was, left);
      else this.#holds(place, this.leaves());
      this.#goesDown();
      if (was) givesBack(place, was.focused);
      this.#flies({ place, game }, 0, at, land);
    });
  }
  /** The document stays as long as the page in the frame is, so it can be scrolled at once. */
  #standsFor(place: HTMLElement, was: Left, { wide, high }: Left): void {
    const isSame = was.wide === wide && was.high === high;
    if (!isSame) {
      this.#holds(place, { ...was, wide, high });
      this.#goesDown();
      place.querySelector("[data-opened]")?.scrollIntoView({ block: "center", behavior: "instant" });
    }
    const { scrollHeight, scrollTop } = insideOf(place);
    if (this.#stands) this.#stands.style.height = `${scrollHeight}px`;
    scrollTo({ top: scrollTop, behavior: "instant" });
    addEventListener("scroll", this.#follows);
  }
  readonly #follows = () => {
    const place = document.querySelector<HTMLElement>(".page[data-framed]:not([data-lies])");
    if (place) insideOf(place).scrollTop = scrollY;
  };

  #flies(lies: Lies, to: 0 | 1, at: number | null, land: () => void): void {
    const flying = this.#wasShown ? null : (this.#flights?.fly(lies, to, at) ?? null);
    this.#wasShown = false;
    this.#now = flying;
    if (!flying) return land();
    void flying.done.then((hasLanded) => {
      if (!hasLanded) return;
      this.#now = null;
      land();
    });
  }

  /** A page goes into the frame, and not a pixel of it moves. */
  #holds(page: HTMLElement, left: Left): void {
    if (!this.#framed.has(page)) insideOf(page).style.paddingBlock = `${left.down}px ${Math.max(0, left.under)}px`;
    this.#framed.set(page, left);
    page.dataset.framed = "";
    Object.assign(page.style, { width: `${left.wide}px`, height: `${left.high}px` });
    this.#scrolls.set(page, left.scroll);
  }
  #goesDown(): void {
    for (const [page, scroll] of this.#scrolls) insideOf(page).scrollTop = scroll;
    this.#scrolls.clear();
  }
  #letsLoose(page: HTMLElement): void {
    this.letsGo();
    this.#framed.delete(page);
    delete page.dataset.framed;
    delete page.dataset.sleeps;
    for (const one of [page, insideOf(page)]) one.removeAttribute("style");
  }
  /** The document is as long as its own page again. */
  letsGo(): void {
    removeEventListener("scroll", this.#follows);
    if (this.#stands) this.#stands.style.height = "";
  }
  ends(): void {
    this.#now?.leaves();
    this.letsGo();
    this.#stands?.remove();
    removeEventListener("popstate", this.#hears, { capture: true });
  }
}

/** One part of a new page with each picture. */
function comesInParts(page: HTMLElement): void {
  const parts = [...page.querySelectorAll<HTMLElement>("[data-later]")];
  const next = () => {
    const part = parts.shift();
    if (!part) return page.removeAttribute("data-comes");
    part.dataset.come = "";
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

/** The keyboard goes on where it was, or at the cover when that is gone, as in a dialog. */
function givesBack(place: HTMLElement, focused: Element | null): void {
  if (!focused || !place.contains(focused)) return;
  for (const one of [focused, place.querySelector("[data-opened]")]) {
    if (one instanceof HTMLElement && document.activeElement !== one) one.focus({ preventScroll: true });
    if (document.activeElement === one) return;
  }
}

/** An `id` belongs to one element of a document. What sleeps gives its own away, or a jump to "#content" would end there. */
export function setIds(page: HTMLElement, isAwake: boolean): void {
  const [from, to] = isAwake ? (["data-id", "id"] as const) : (["id", "data-id"] as const);
  for (const one of page.querySelectorAll(`[${from}]`)) {
    one.setAttribute(to, one.getAttribute(from) ?? "");
    one.removeAttribute(from);
  }
}
