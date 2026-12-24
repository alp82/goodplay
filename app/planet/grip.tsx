import { type RefObject, useEffect, useState } from "react";
import { Sign } from "./sign";

/** What the list below the planet is pulled up by, and pushed down again. */
export function Grip({ list }: { list: RefObject<HTMLElement | null> }) {
  const [isUp, setUp] = useState(false);
  useEffect(() => {
    // At the very top nothing is up yet, also when the styles come a moment after the page.
    const look = () => setUp(scrollY > 0 && list.current!.getBoundingClientRect().top < innerHeight / 2);
    look();
    addEventListener("scroll", look, { passive: true });
    return () => removeEventListener("scroll", look);
  }, [list]);
  const move = () => {
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    scrollTo({ top: isUp ? 0 : list.current!.getBoundingClientRect().top + scrollY, behavior });
  };
  return (
    <button type="button" className="planet-grip" data-up={isUp || undefined} onClick={move} aria-label={isUp ? "Back to the planet" : "Show the list"}>
      <Sign name={isUp ? "planet" : "up"} />
    </button>
  );
}

/** The filters stand in one row beside the planet. A browser leaves one that Tab reaches half out of sight. */
export function useFilterInSight(list: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const element = list.current!;
    const show = ({ target }: FocusEvent) => {
      const filter = (target as Element).matches(":focus-visible") && (target as Element).closest(".filters .pill");
      if (filter) filter.scrollIntoView({ block: "nearest", inline: "center" });
    };
    element.addEventListener("focusin", show);
    return () => element.removeEventListener("focusin", show);
  }, [list]);
}

/** False until somebody goes to the list below the planet. Its large covers wait for that, so that the planet's come first. */
export function useGoesThere(list: RefObject<HTMLElement | null>): boolean {
  const [goes, setGoes] = useState(false);
  useEffect(() => {
    if (goes) return;
    const element = list.current!;
    const go = () => setGoes(true);
    addEventListener("scroll", go, { passive: true });
    for (const way of ["pointerover", "focusin"]) element.addEventListener(way, go);
    return () => {
      removeEventListener("scroll", go);
      for (const way of ["pointerover", "focusin"]) element.removeEventListener(way, go);
    };
  }, [goes, list]);
  return goes;
}
