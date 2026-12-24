import type { Moments } from "../moments.ts";

/** So long after the planet's first picture they are fetched, in milliseconds. */
const LATER = 250;

/** Brings the effects once the planet is there. When they don't come nothing is missing. */
export function playLater(moments: Moments): () => void {
  let isHere = true;
  let stops = (): void => {};
  const asks = setTimeout(() => {
    import("./play.ts").then(({ playEffects }) => {
      if (isHere) stops = playEffects(moments);
    }, () => {});
  }, LATER);
  return () => {
    isHere = false;
    clearTimeout(asks);
    stops();
  };
}
