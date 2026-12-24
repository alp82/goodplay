import { type RefObject, useEffect, useRef } from "react";
import type { Verdict } from "../../../core/taste/verdicts.ts";
import type { Table } from "../../taste/table.ts";
import { EASE_IN_OUT } from "../../wall/motion.ts";
import { coverAddress } from "../cover";

const FLIES = 440;

/**
 * A cover that somebody has said something about flies off: a loved one to the
 * others that they loved, and any other to the button that takes it back.
 * However they say it, with a tap, the buttons on the cover or a key, it
 * leaves the same way.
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
    if (!before || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    for (const { game } of taken) {
      const verdict = verdicts.get(game.id);
      const from = seen.current.get(game.id);
      if (!verdict || before.has(game.id) || !from || !game.coverImageId) continue;
      const to = start.current!.querySelector(verdict === "loved" ? ".landing" : ".last")?.getBoundingClientRect();
      if (to) fly(coverAddress(game.coverImageId), from, to);
    }
  }, [start, taken, verdicts]);
}

function fly(picture: string, from: DOMRect, to: DOMRect) {
  const cover = document.createElement("div");
  cover.className = "flying";
  cover.setAttribute("aria-hidden", "true");
  Object.assign(cover.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px`, height: `${from.height}px`, backgroundImage: `url(${picture})` });
  document.body.append(cover);
  const [x, y] = [to.left + to.width / 2 - from.left - from.width / 2, to.top + to.height / 2 - from.top - from.height / 2];
  const done = () => cover.remove();
  cover.animate([{ transform: "none" }, { transform: `translate(${x}px, ${y}px) scale(${to.height / from.height})` }], { duration: FLIES, easing: EASE_IN_OUT, fill: "forwards" }).finished.then(done, done);
}
