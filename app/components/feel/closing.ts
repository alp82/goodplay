import { type RefObject, useEffect, useRef } from "react";

/**
 * Closes what is open when somebody presses anywhere else, or Escape. With
 * Escape the focus goes back to what opened it: whatever in the box says with
 * `aria-expanded` that it is open.
 */
export function useClosing(open: boolean, close: () => void): RefObject<HTMLElement | null> {
  const box = useRef<HTMLElement>(null);
  const latest = useRef(close);
  useEffect(() => void (latest.current = close));
  useEffect(() => {
    if (!open) return;
    const press = (event: Event) => {
      if (!box.current?.contains(event.target as Node)) latest.current();
    };
    const key = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      const opener = [...(box.current?.querySelectorAll<HTMLElement>("[aria-expanded=true]") ?? [])].find((one) => one.getClientRects().length > 0);
      latest.current();
      opener?.focus({ preventScroll: true });
    };
    addEventListener("pointerdown", press);
    addEventListener("keydown", key);
    return () => {
      removeEventListener("pointerdown", press);
      removeEventListener("keydown", key);
    };
  }, [open]);
  return box;
}
