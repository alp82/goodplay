import { bring } from "../../planet/bring.ts";
import type { Moments } from "../moments.ts";
import { LANDS } from "../words.ts";

/** So long after the planet's first picture they are fetched, in milliseconds. */
const LATER = 250;

/** What brings the effects. The page hands it over: an import that waits would lead from here to the page's root, and bring its styles along a second time. */
export type Effects = () => Promise<{ playEffects(moments: Moments, kit: Kit): () => void }>;
/** What the planet has at hand anyway: how a file is fetched, and its groups. If the effects imported them, other pages would have to load more at first. */
const KIT = { bring, lands: LANDS };
export type Kit = typeof KIT & { wake?: () => void };

/** Brings the effects once the planet is there. When they don't come nothing is missing. */
export function playLater(moments: Moments, effects: Effects, wake: () => void): () => void {
  let isHere = true;
  let stops = (): void => {};
  const asks = setTimeout(() => {
    effects().then(({ playEffects }) => {
      if (!isHere) return;
      stops = playEffects(moments, { ...KIT, wake });
      wake();
    }, () => {});
  }, LATER);
  return () => {
    isHere = false;
    clearTimeout(asks);
    stops();
  };
}
