import { followList } from "../taste/store.ts";
import type { Pictures } from "./pictures.ts";
import type { Play } from "./play.ts";

/** Wake on the event itself. No timer or extra frame stands between the hand and the next picture. */
export function wakeOnChange(element: HTMLElement, { book, glass }: Play, { wake }: Pictures): () => void {
  const stop = new AbortController();
  const options = { capture: true, passive: true, signal: stop.signal };
  for (const name of ["pointerdown", "pointermove", "pointerup", "pointercancel", "pointerleave", "wheel", "keydown", "keyup", "focus", "blur", "click"]) element.addEventListener(name, wake, options);
  for (const name of ["resize", "online", "pageshow"]) addEventListener(name, wake, options);
  document.addEventListener("visibilitychange", wake, options);
  book.onCome = glass.covers.onCome = wake;
  const forget = followList(wake);
  return () => {
    stop.abort();
    forget();
  };
}
