import { type RefObject, useEffect, useRef } from "react";
import type { Verdict } from "../../../core/taste/verdicts.ts";
import type { Table } from "../../taste/table.ts";
import { EASE_IN_OUT, EASE_OUT } from "../../wall/motion.ts";
import { coverAddress } from "../cover";

const [FLIES, COMES] = [440, 400];
/** The first games come out of the shelf when the third loved one has landed there, one right after the other. */
const [FIRST_WAIT, FIRST_STEP] = [360, 35];

const isCalm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/**
 * A cover that somebody has said something about flies off: a loved one to its
 * place on the shelf, and any other to the button that takes it back. However
 * they say it, with a tap, the buttons on the cover or a key, it leaves the
 * same way.
 */
export function useFlight(start: RefObject<HTMLElement | null>, taken: Table["taken"], verdicts: ReadonlyMap<number, Verdict>) {
  const seen = useRef(new Map<number, DOMRect>());
  /** The games that have left already. */
  const flown = useRef<Set<number> | null>(null);
  useEffect(() => {
    // Where each cover lies is noted right before anything can change it.
    const note = () => {
      seen.current = new Map([...start.current!.querySelectorAll(".brick .cover")].map((cover) => [Number(cover.closest<HTMLElement>(".brick")?.dataset.game), cover.getBoundingClientRect()]));
    };
    addEventListener("pointerdown", note, true);
    addEventListener("keydown", note, true);
    return () => {
      removeEventListener("pointerdown", note, true);
      removeEventListener("keydown", note, true);
    };
  }, [start]);

  useEffect(() => {
    const before = flown.current;
    flown.current = new Set(taken.map(({ game }) => game.id));
    if (!before || isCalm()) return;
    for (const { game } of taken) {
      const verdict = verdicts.get(game.id);
      const from = seen.current.get(game.id);
      if (!verdict || before.has(game.id) || !from || !game.coverImageId) continue;
      const to = start.current!.querySelector(verdict === "loved" ? ".slot[data-comes]" : ".last")?.getBoundingClientRect();
      if (to) fly(coverAddress(game.coverImageId), from, to);
    }
  }, [start, taken, verdicts]);
}

function fly(picture: string, from: DOMRect, to: DOMRect) {
  const cover = document.createElement("div");
  cover.className = "goes-over";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, backgroundImage: `url(${picture})` });
  document.body.append(cover);
  const done = () => cover.remove();
  cover.animate([{ transform: "none" }, { transform: towards(from, to) }], { duration: FLIES, easing: EASE_IN_OUT, fill: "forwards" }).finished.then(done, done);
}

/** What brings something from its own place to another one, as high as that. */
function towards(own: DOMRect, to: DOMRect): string {
  const [x, y] = [to.left + to.width / 2 - own.left - own.width / 2, to.top + to.height / 2 - own.top - own.height / 2];
  return `translate(${x}px, ${y}px) scale(${to.height / own.height})`;
}

/** Something comes from another place on the page to its own one. Returns what stops it. */
export function comeFrom(what: HTMLElement, from: Element | null, delay = 0): (() => void) | undefined {
  if (!from || isCalm()) return undefined;
  const flight = what.animate([{ transform: towards(what.getBoundingClientRect(), from.getBoundingClientRect()), opacity: 0 }, { opacity: 1, offset: 0.18 }, { transform: "none" }], { duration: COMES, delay, easing: EASE_OUT, fill: "backwards" });
  return () => flight.cancel();
}

/** The first games for somebody come out of the last one that they loved. */
export const outOfTheShelf = (tile: HTMLElement, at: number) => comeFrom(tile, document.querySelector(".slot[data-comes]"), FIRST_WAIT + at * FIRST_STEP);
