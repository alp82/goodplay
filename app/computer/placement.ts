interface Bounds { top: number; left: number; width: number; height: number }
const EDGE = 10;
const GAP = 6;
const TALL = 492;

export function placement(field: Bounds, viewport: Bounds) {
  const start = viewport.top + EDGE;
  const end = viewport.top + viewport.height - EDGE;
  const below = end - Math.max(start, field.top + field.height + GAP);
  const above = Math.min(end, field.top - GAP) - start;
  const up = below < TALL && (above > below || above >= 400);
  const width = Math.min(430, viewport.width - 2 * EDGE);
  const left = Math.max(viewport.left + EDGE, Math.min(viewport.left + viewport.width - width - EDGE, field.left + (field.width - width) / 2));
  const height = Math.min(TALL, Math.max(0, up ? above : below));
  const top = up ? start + above : end - below;
  return { left, width, height, top, up };
}

// Only the list scrolls. scrollIntoView would move every scrollable ancestor.
export function reveal(list: HTMLElement, center: boolean) {
  const row = list.querySelector<HTMLElement>("[data-active]");
  if (!row) return;
  const label = list.querySelector<HTMLElement>(".pc-family")?.offsetHeight ?? 0;
  const top = row.getBoundingClientRect().top - list.getBoundingClientRect().top;
  const bottom = top + row.offsetHeight;
  if (center) {
    const group = row.closest('[role="group"]');
    const start = group ? group.getBoundingClientRect().top - list.getBoundingClientRect().top - 5 : -Infinity;
    list.scrollTop += Math.max(start, top - (list.clientHeight + label - row.offsetHeight) / 2);
  }
  else if (top < label) list.scrollTop += top - label - 2;
  else if (bottom > list.clientHeight) list.scrollTop += bottom - list.clientHeight + 2;
}

export function follow(input: HTMLElement, list: HTMLElement) {
  const area = window.visualViewport;
  const update = () => {
    const view = { left: area?.offsetLeft ?? 0, top: area?.offsetTop ?? 0, width: area?.width ?? innerWidth, height: area?.height ?? innerHeight };
    const box = placement(input.getBoundingClientRect(), view);
    Object.assign(list.style, {
      left: box.left + "px", width: box.width + "px", top: box.top + "px",
      maxHeight: box.height + "px", transform: box.up ? "translateY(-100%)" : "",
    });
    reveal(list, true);
  };
  list.showPopover();
  update();
  const panel = input.closest("dialog");
  panel?.addEventListener("scroll", update);
  area?.addEventListener("resize", update);
  area?.addEventListener("scroll", update);
  window.addEventListener("resize", update);
  return () => {
    if (list.matches(":popover-open")) list.hidePopover();
    panel?.removeEventListener("scroll", update);
    area?.removeEventListener("resize", update);
    area?.removeEventListener("scroll", update);
    window.removeEventListener("resize", update);
  };
}
