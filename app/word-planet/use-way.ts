import { type RefObject, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useNavigationType } from "react-router";
import { glides, glideTo, hearGlide, isCovered } from "../planet/glide.ts";

/** What the list below the planet shows. */
export interface Listed {
  /** Another one means another list. */
  search: string;
  /** The same without the page: whoever leafs through a list stays in it. */
  place: string;
  /** Somebody has asked for this list, so it comes up over the planet. */
  comesUp: boolean;
}

const hasPlanet = () => "planet" in document.documentElement.dataset;

/** The list comes to its beginning, below the line. */
function begin(list: HTMLElement): void {
  list.scrollIntoView({ block: "start", behavior: "instant" });
}

/**
 * The way between the planet and what was found, which is one movement of one
 * page. A search glides the list up, and taking it back glides it down again.
 * Gives what the list shows: until the planet is free, that is what was there before.
 */
export function useWay<List extends Listed>(now: List, list: RefObject<HTMLElement | null>): List {
  const isBack = useNavigationType() === "POP";
  const before = useRef<List | null>(null);
  const [leaves, setLeaves] = useState<List | null>(null);
  useLayoutEffect(() => {
    const last = before.current;
    before.current = now;
    if (last && last.search === now.search) return;
    const from = scrollY;
    const wasUp = isCovered();
    const comesUp = now.comesUp || (wasUp && last?.place === now.place);
    const old = hasPlanet() && last && wasUp && !comesUp ? last : null;
    // Going back, the browser's own place for this page may be in the list, and then nothing glides.
    setLeaves(isBack ? null : old);
    // The browser's own place for this page is set right after this, and before anybody sees it.
    queueMicrotask(() => {
      const element = list.current;
      if (!element) return;
      if (!hasPlanet()) {
        if (last && !isBack && element.getBoundingClientRect().top < 0) begin(element);
        return;
      }
      const goesUp = isBack ? isCovered() : comesUp;
      // Whoever comes from another page finds everything in its place.
      if (!last) return goesUp && !isBack ? begin(element) : undefined;
      if (goesUp && wasUp) return isBack ? undefined : begin(element);
      if (goesUp === wasUp) return setLeaves(null);
      if (isBack && old) flushSync(() => setLeaves(old));
      scrollTo({ top: from, behavior: "instant" });
      glideTo(goesUp, element);
      const stop = hearGlide(() => {
        if (glides() !== null) return;
        stop();
        setLeaves((kept) => (kept === last ? null : kept));
      });
    });
  }, [now, list, isBack]);
  return leaves ?? now;
}
