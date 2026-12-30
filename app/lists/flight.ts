import { useLayoutEffect, useRef, type PointerEvent } from "react";

export const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
export const settle = "cubic-bezier(.2,.8,.2,1)";
const drops = new WeakMap<Element, { id: string; rect: DOMRect }>();
// The same cover can be a new DOM node after it crosses a tier or design.
export function useFlight(layout: string) {
  const stage = useRef<HTMLDivElement>(null);
  const last = useRef(new Map<string, DOMRect>());
  useLayoutEffect(() => {
    const box = stage.current;
    if (!box || !layout) return;
    const release = drops.get(box);
    drops.delete(box);
    const next = new Map<string, DOMRect>();
    for (const el of box.querySelectorAll<HTMLElement>("[data-flight]")) {
      const id = el.dataset.flight ?? "";
      const rect = el.getBoundingClientRect();
      const before = release?.id === id ? release.rect : last.current.get(id);
      next.set(id, rect);
      if (!before || still() || !rect.width || rect.bottom < 0 || rect.top > innerHeight) continue;
      if (el.getAnimations().some((a) => a.playState === "running")) continue;
      const x = before.left - rect.left,
        y = before.top - rect.top;
      if (Math.abs(x) + Math.abs(y) < 2) continue;
      el.animate(
        [
          { translate: x + "px " + y + "px", scale: String(before.width / rect.width), transformOrigin: "top left", zIndex: 3 },
          { translate: "0px 0px", scale: "1", transformOrigin: "top left", zIndex: 1 },
        ],
        { duration: 420, easing: settle },
      );
    }
    last.current = next;
  }, [layout]);
  return stage;
}

// Capture only a handle or a movable cover. Taps still use the same path as Enter.
export function dragCover(e: PointerEvent<HTMLButtonElement>, drop: (slot: number) => void) {
  if (e.button !== 0 || !e.isPrimary) return;
  const tile = e.currentTarget,
    scope = tile.closest(".print");
  const { clientX: x, clientY: y } = e;
  let over: HTMLElement | null = null,
    moving = false;
  tile.setPointerCapture(e.pointerId);
  const move = (event: globalThis.PointerEvent) => {
    const dx = event.clientX - x,
      dy = event.clientY - y;
    if (!moving && Math.hypot(dx, dy) < 6) return;
    moving = true;
    tile.dataset.moving = "";
    tile.style.translate = dx + "px " + dy + "px";
    over?.removeAttribute("data-over");
    const target = document.elementFromPoint(event.clientX, event.clientY)?.closest<HTMLElement>("[data-drop]") ?? null;
    over = scope?.contains(target) ? target : null;
    if (over) over.dataset.over = "";
  };
  const end = (event: globalThis.PointerEvent) => {
    tile.onpointermove = null;
    tile.onpointerup = null;
    tile.onpointercancel = null;
    if (moving && scope && over && event.type === "pointerup" && tile.dataset.flight) {
      drops.set(scope, { id: tile.dataset.flight, rect: tile.getBoundingClientRect() });
      tile.style.transition = "none";
      requestAnimationFrame(() => (tile.style.transition = ""));
    }
    delete tile.dataset.moving;
    tile.style.translate = "";
    over?.removeAttribute("data-over");
    if (!moving) return;
    const suppress = (ev: MouseEvent) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    tile.addEventListener("click", suppress, { once: true, capture: true });
    setTimeout(() => tile.removeEventListener("click", suppress, true), 100);
    if (event.type === "pointerup" && over) drop(Number(over.dataset.drop));
  };
  tile.onpointermove = move;
  tile.onpointerup = end;
  tile.onpointercancel = end;
}
