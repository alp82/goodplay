import { use, useLayoutEffect, useSyncExternalStore } from "react";
import { Nonce } from "../policy.ts";

const SAYS_IT = 'if(window.WebGL2RenderingContext)document.documentElement.dataset.planet=""';
let canFly = "WebGL2RenderingContext" in globalThis;
const heardBy = new Set<() => void>();
const say = () => {
  document.documentElement.toggleAttribute("data-planet", canFly);
  for (const hears of heardBy) hears();
};
const hear = (change: () => void) => {
  heardBy.add(change);
  return () => void heardBy.delete(change);
};
/** Whether a planet can be there. On the server nobody knows it. */
export const useCanFly = (): boolean => useSyncExternalStore(hear, () => canFly, () => canFly);
// Whoever comes from another page of ours has the script below without it being run.
if (canFly) say();

/** The planet didn't start, so its pages are lists from now on. */
export function staysOnGround(): void {
  canFly = false;
  say();
}

/** The graphics card is back, or another page may try. */
export function fliesAgain(): void {
  canFly = "WebGL2RenderingContext" in globalThis;
  say();
}

/** Says it before the first picture of the page. Without scripts or without a graphics card "All games" is a list. */
export function CanFly() {
  const nonce = use(Nonce);
  // The page for an error builds everything anew, and what stood on the document is gone.
  useLayoutEffect(say, []);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SAYS_IT }} />;
}
