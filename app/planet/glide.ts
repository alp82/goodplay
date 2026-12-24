// The page glides between the planet and the list below it. There is one glide at a time, whoever asks for it.

/** A page that hasn't moved for so long, in milliseconds, doesn't glide any more. Where it should be that is sure sooner. */
const [OVER, THERE] = [1000, 300];

let goesUp: boolean | null = null;
const heardBy = new Set<() => void>();
const say = () => heardBy.forEach((hears) => hears());

/** Ends what is on its way. The page stays where it is. */
export let stopGlide = () => {};

/** True on the way to the list, false on the way back to the planet, and null while the page stands. */
export const glides = () => goesUp;

export function hearGlide(change: () => void): () => void {
  heardBy.add(change);
  return () => heardBy.delete(change);
}

/** Glides to the list, or back to the planet. */
export function glideTo(up: boolean, list: HTMLElement): void {
  stopGlide();
  // The line stays above the list.
  const left = () => (up ? list.getBoundingClientRect().top - parseFloat(getComputedStyle(list).scrollMarginTop) : -scrollY);
  const behavior = matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
  const glide = () => scrollTo({ top: scrollY + left(), behavior });
  let timer = setTimeout(() => stopGlide(), OVER);
  let before = Math.abs(left());
  const follow = () => {
    const now = Math.abs(left());
    // A browser that is turned round in the first moments of a glide believes that it is there already, and stops a little further on.
    if (now > before) glide();
    before = now;
    clearTimeout(timer);
    timer = setTimeout(() => stopGlide(), now < 2 ? THERE : OVER);
  };
  // Somebody's own hand goes first. One that turns the planet doesn't move the page.
  const hand = ({ target }: Event) => (target as Element).tagName !== "CANVAS" && stopGlide();
  const heard = [["scroll", follow], ["wheel", () => stopGlide()], ["touchmove", hand]] as const;
  for (const [what, then] of heard) addEventListener(what, then, { passive: true });
  stopGlide = () => {
    stopGlide = () => {};
    clearTimeout(timer);
    for (const [what, then] of heard) removeEventListener(what, then);
    goesUp = null;
    say();
  };
  goesUp = up;
  say();
  glide();
}

/** Whether the list has come up over the planet. */
export const isCovered = (): boolean => scrollY >= 1;

/** Whoever steers the planet gets all of it back. */
export function uncover(list: HTMLElement): void {
  if (goesUp !== false && isCovered()) glideTo(false, list);
}

/** Two fingers push the list down as far as they go. False when there is nothing to push. */
export function pushDown(by: number): boolean {
  if (goesUp === false || !isCovered()) return false;
  stopGlide();
  scrollBy({ top: -by, behavior: "instant" });
  return true;
}
