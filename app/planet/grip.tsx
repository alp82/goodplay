import { type MouseEvent, type PointerEvent, type RefObject, useEffect, useState } from "react";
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
  const [goesUp, setGoesUp] = useGlide(list);
  // On the way it is where the page goes that counts, so that another press turns it round.
  const leadsBack = goesUp ?? isUp;
  const move = () => setGoesUp(!leadsBack);

  // The button glides away below a mouse or a finger, and then no click comes. So it holds on to them, and the press counts when they let go.
  const hold = ({ currentTarget, pointerId }: PointerEvent<HTMLElement>) => currentTarget.setPointerCapture(pointerId);
  const letGo = ({ button }: PointerEvent) => button === 0 && move();
  // The keyboard, and a program that reads the page, click without either.
  const click = ({ detail }: MouseEvent) => detail === 0 && move();
  return (
    <button type="button" className="planet-grip" data-up={isUp || undefined} onPointerDown={hold} onPointerUp={letGo} onClick={click} aria-label={leadsBack ? "Back to the planet" : "Show the list"}>
      <Sign name={leadsBack ? "planet" : "up"} />
    </button>
  );
}

/** A page that hasn't moved for so long, in milliseconds, doesn't glide any more. Where it should be that is sure sooner. */
const [OVER, THERE] = [1000, 300];

/** Glides to the list, or back to the planet. Says which of them as long as it is on the way, and null otherwise. */
function useGlide(list: RefObject<HTMLElement | null>): [boolean | null, (goesUp: boolean) => void] {
  const [goesUp, setGoesUp] = useState<boolean | null>(null);
  useEffect(() => {
    if (goesUp === null) return;
    const end = () => setGoesUp(null);
    const left = () => (goesUp ? list.current!.getBoundingClientRect().top : -scrollY);
    const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const glide = () => scrollTo({ top: scrollY + left(), behavior });
    let timer = setTimeout(end, OVER);
    let before = Math.abs(left());
    const follow = () => {
      const now = Math.abs(left());
      // A browser that is turned round in the first moments of a glide believes that it is there already, and stops a little further on.
      if (now > before) glide();
      before = now;
      clearTimeout(timer);
      timer = setTimeout(end, now < 2 ? THERE : OVER);
    };
    glide();
    // Somebody's own hand goes first.
    const heard = [["scroll", follow], ["wheel", end], ["touchmove", end]] as const;
    for (const [what, then] of heard) addEventListener(what, then, { passive: true });
    return () => {
      clearTimeout(timer);
      for (const [what, then] of heard) removeEventListener(what, then);
    };
  }, [goesUp, list]);
  return [goesUp, setGoesUp];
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
