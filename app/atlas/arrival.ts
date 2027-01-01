import type { Place } from "../word-planet/groups.ts";
import { fly } from "./sign";

/** From the Gameplay section, expand to the full window. Deep links and
 * steps within the map keep their usual flights. */
export function arriveFromStage(host: HTMLElement, area?: Place) {
  const stage = document.querySelector(".page:not([data-lies]) #traits[data-in-flight]");
  const dialog = host.closest("dialog");
  if (!stage || !dialog) return false;
  stage.removeAttribute("data-in-flight");
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return true;
  const rect = stage.getBoundingClientRect();
  const mascot = stage.querySelector(".at-mascot canvas")?.getBoundingClientRect();
  dialog.animate([{ clipPath: `inset(${Math.max(0, rect.top)}px 0 ${Math.max(0, innerHeight - rect.bottom)}px 0)` }, { clipPath: "inset(0 0 0 0)" }], {
    duration: 410,
    easing: "cubic-bezier(.22,.74,.24,1)",
  });
  if (area) fly(mascot, host.querySelector(".gp-title canvas"));
  else
    for (const island of host.querySelectorAll<HTMLElement>("[data-visit]")) {
      const group = stage.querySelector('[data-land="' + island.dataset.visit + '"]');
      const from = group?.querySelector(".at-clock") ? mascot : group?.querySelector(".sign")?.getBoundingClientRect();
      fly(from, island.querySelector("canvas"));
    }
  return true;
}
