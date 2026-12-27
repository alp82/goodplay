const DURATION = 200;

const isCalm = matchMedia("(prefers-reduced-motion: reduce)");
/** Where each choice stood when somebody pressed last. */
const before = new Map<HTMLElement, number>();

/** The page has changed by then, and nobody has seen it yet. */
const changes = new MutationObserver(() => {
  for (const [slot, left] of before) {
    const by = left - slot.offsetLeft;
    if (by === 0 || !slot.isConnected) continue;
    before.set(slot, slot.offsetLeft);
    slot.animate({ translate: [`${by}px`, "0px"] }, { duration: DURATION, easing: "cubic-bezier(0.23, 1, 0.32, 1)" });
  }
});

/**
 * From now on whatever a press moves aside in the line goes there quickly, and not in a jump. The line changes only with
 * the answer of the server, so it waits for that. It begins with the panels, because nothing is chosen before they are
 * there. It hears every press, and so also those in the panel of the computer.
 */
export function glideAside(): void {
  document.addEventListener("click", () => {
    changes.disconnect();
    before.clear();
    if (isCalm.matches) return;
    for (const slot of document.querySelectorAll<HTMLElement>(".line-slots > *")) before.set(slot, slot.offsetLeft);
    for (const line of document.querySelectorAll(".line")) changes.observe(line, { subtree: true, childList: true, characterData: true, attributeFilter: ["data-on", "data-picked"] });
  }, true);
}
