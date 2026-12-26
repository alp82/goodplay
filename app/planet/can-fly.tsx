import { use, useLayoutEffect, useSyncExternalStore } from "react";
import { Nonce } from "../policy.ts";

// Even if the entry script never arrives the list must come back. Both planets clear the mark once they can draw.
const STARTUP = 15_000;
const SAYS_IT = import.meta.env.SSR ? `if(window.WebGL2RenderingContext){let d=document.documentElement.dataset;d.planet="waiting";setTimeout(()=>{if(d.planet==="waiting")delete d.planet},${STARTUP})}` : "";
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
  useLayoutEffect(() => {
    say();
    if (canFly && !document.querySelector(".on-planet")) document.documentElement.dataset.planet = "";
  }, []);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SAYS_IT }} />;
}
