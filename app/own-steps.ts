/** What a page does with steps in the browser's history that it made itself. */
type Hears = (event: PopStateEvent) => void;

let hears: Hears | null = null;

/**
 * Hears of every step back or forward before the router does, and may keep it from hearing.
 * A window calls whoever has asked first, so the root calls this, which is loaded before the router begins to listen.
 */
export function listenFirst(): void {
  if (typeof window !== "undefined") addEventListener("popstate", (event) => hears?.(event));
}

export function hearOwnSteps(then: Hears): () => void {
  hears = then;
  return () => {
    if (hears === then) hears = null;
  };
}
