import { bring } from "../../planet/bring.ts";
import type { Moments } from "../moments.ts";

/** So long after the planet's first picture they are fetched, in milliseconds. */
const LATER = 250;

/** What brings the effects. The page hands it over: an import that waits would lead from here to the page's root, and bring its styles along a second time. */
export type Effects = () => Promise<{ playEffects(moments: Moments, bring: Bring): () => void }>;
/** How they fetch a file. They get it from here: if they imported it themselves, each page would load one more file at first. */
export type Bring = typeof bring;

/** Brings the effects once the planet is there. When they don't come nothing is missing. */
export function playLater(moments: Moments, effects: Effects): () => void {
  let isHere = true;
  let stops = (): void => {};
  const asks = setTimeout(() => {
    effects().then(({ playEffects }) => {
      if (isHere) stops = playEffects(moments, bring);
    }, () => {});
  }, LATER);
  return () => {
    isHere = false;
    clearTimeout(asks);
    stops();
  };
}
