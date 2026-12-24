import { type RefObject, useEffect, useRef } from "react";

/** So far a list that opens stays away from the edge of the screen. It is the page's own margin on a phone. */
const EDGE = 16;

/** A list may become so high. */
const HIGH = 440;

/** Moves what opens at a word so far to the left that all of it is on the screen, and above its word where there is no room below. */
export function keepInSight(list: HTMLElement) {
  const { top, bottom } = (list.parentElement ?? list).getBoundingClientRect();
  const below = innerHeight - bottom;
  list.toggleAttribute("data-up", below < HIGH && top > below);
  const { left, right } = list.getBoundingClientRect();
  const out = Math.max(0, right - (document.documentElement.clientWidth - EDGE));
  if (out > 0) list.style.translate = `${-Math.min(out, left - EDGE)}px 0`;
}

/**
 * Closes what is open when somebody presses or goes anywhere else, and with
 * Escape. Then the focus goes back to what opened it: whatever in the box says with
 * `aria-expanded` that it is open.
 */
export function useClosing(open: boolean, close: () => void): RefObject<HTMLElement | null> {
  const box = useRef<HTMLElement>(null);
  const latest = useRef(close);
  useEffect(() => void (latest.current = close));
  useEffect(() => {
    if (!open) return;
    const leave = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) latest.current();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const opener = [...(box.current?.querySelectorAll<HTMLElement>("[aria-expanded=true]") ?? [])].find((one) => one.getClientRects().length > 0);
      latest.current();
      opener?.focus({ preventScroll: true });
    };
    addEventListener("pointerdown", leave);
    addEventListener("focusin", leave);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointerdown", leave);
      removeEventListener("focusin", leave);
      removeEventListener("keydown", key);
    };
  }, [open]);
  return box;
}
