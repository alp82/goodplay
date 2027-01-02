import { useEffect, useLayoutEffect, useRef } from "react";
import { settle, still } from "./flight";

// Position is calculated from the slots, independent of the animated rows.
function slot(list: HTMLOListElement, y: number, boundaries: number[]) {
  const box = list.getBoundingClientRect();
  const offset = y - box.top;
  // Tiers have different heights. Keep their starting boundaries as the
  // rows trade places, so a stationary pointer cannot keep swapping them.
  if (boundaries.length) {
    const next = boundaries.findIndex((top) => top > offset);
    return next === -1 ? boundaries.length : next;
  }
  const n = list.children.length;
  return list.start - 1 + Math.max(0, Math.min(n - 1, Math.floor((offset * n) / box.height)));
}
function useRows(order: string) {
  const rows = useRef<HTMLOListElement>(null);
  const previous = useRef(new Map<Element, number>());
  useLayoutEffect(() => {
    const list = rows.current;
    if (!order || !list || still()) return;
    const offsets = new Map<Element, number>();
    for (const row of list.querySelectorAll("li")) {
      const y = row.offsetTop;
      offsets.set(row, y);
      const old = previous.current.get(row);
      if (old !== undefined && old !== y && !row.classList.contains("target")) {
        row.animate([{ translate: "0 " + (old - y) + "px" }, { translate: "0 0" }], { duration: 190, easing: settle });
      }
    }
    previous.current = offsets;
  }, [order]);
  return rows;
}
// Shift a full window one row at a time after the last visible row.
// Dragging can cross page boundaries without mounting every game.
function scrollEdge(panel: HTMLElement, list: HTMLOListElement, y: number) {
  const bounds = panel.getBoundingClientRect();
  if (y < bounds.top + 28) {
    if (list.getBoundingClientRect().top >= bounds.top - 1 && list.start > 1) return -1;
    panel.scrollTop -= 8;
  }
  if (y > bounds.bottom - 28) {
    if (list.getBoundingClientRect().bottom <= bounds.bottom + 1) return 1;
    panel.scrollTop += 8;
  }
  return 0;
}
export interface Drag<T> {
  key: string;
  id: T;
  to: number;
}
interface DragOptions<T> {
  key: string;
  order: string;
  drag: Drag<T> | null;
  preview: React.Dispatch<React.SetStateAction<Drag<T> | null>>;
  move: (id: T, to: number) => void;
  paginate?: React.Dispatch<React.SetStateAction<number>>;
  count?: number;
}
export function useDrag<T>({ key, order, drag, preview, move, paginate, count = 0 }: DragOptions<T>) {
  const rows = useRows(order);
  const pointer = useRef({ id: 0, y: 0, anchor: 0, boundaries: [] as number[] });
  const dragging = drag?.key === key;
  useEffect(() => {
    if (!dragging) return;
    const list = rows.current,
      panel = list?.closest("aside");
    if (!list) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape") preview(null);
    }
    let frame = 0,
      shifted = performance.now();
    const follow = () => {
      const y = pointer.current.y;
      const direction = panel ? scrollEdge(panel, list, y) : 0;
      if (!panel && (y < 40 || y > innerHeight - 40)) window.scrollBy({ top: y < 40 ? -8 : 8, behavior: "instant" });
      if (direction && paginate && count > 50 && performance.now() - shifted > 150) {
        shifted = performance.now();
        paginate((first) => (direction < 0 ? Math.max(0, first - 1) : first + 50 < count ? first + 1 : first));
      }
      const to = slot(list, y, pointer.current.boundaries);
      const target = list.querySelector<HTMLElement>(".target");
      if (target) {
        const offset = y - pointer.current.anchor - list.getBoundingClientRect().top - target.offsetTop;
        target.style.translate = "0 " + Math.round(offset) + "px";
      }
      preview((old) => (old && old.to !== to ? { ...old, to } : old));
      frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      for (const row of list.querySelectorAll("li")) row.style.translate = "";
      window.removeEventListener("keydown", cancel);
    };
  }, [dragging, preview, rows, count, paginate]);
  useEffect(() => () => preview(null), [preview]);
  function begin(e: React.PointerEvent, id: T, to: number) {
    const row = e.currentTarget.closest("li");
    if (!e.isPrimary || e.button !== 0 || !rows.current || !row) return;
    rows.current.setPointerCapture(e.pointerId);
    const boundaries = paginate ? [] : Array.from(rows.current.querySelectorAll("li"), (item) => item.offsetTop).slice(1);
    pointer.current = { id: e.pointerId, y: e.clientY, anchor: e.clientY - row.getBoundingClientRect().top, boundaries };
    preview({ key, id, to });
  }
  const handlers: React.HTMLAttributes<HTMLOListElement> = {
    onPointerMove(e) {
      if (pointer.current.id === e.pointerId) pointer.current.y = e.clientY;
    },
    onPointerUp(e) {
      if (!drag || !dragging || pointer.current.id !== e.pointerId) return;
      preview(null);
      move(drag.id, slot(e.currentTarget, e.clientY, pointer.current.boundaries));
    },
    onLostPointerCapture(e) {
      if (e.target === rows.current) preview(null);
    },
    onPointerCancel() {
      preview(null);
    },
  };
  return { active: dragging ? drag.id : null, rows, begin, handlers };
}
