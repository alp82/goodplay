import { useSyncExternalStore } from "react";
import { askCatalog } from "../components/line/ask.ts";
import type { Choice } from "./parts.ts";

const key = "goodplay.computer";
/** Own parts wait here while the filter is off. The panel alone reads them, see apart.ts. */
export const APART = key + ".own";
const listeners = new Set<() => void>();
let current: Choice | null = null;
let revision = 0;

function change(value: Choice | null) {
  revision++;
  current = value;
  // See early.tsx.
  if (!value) delete document.documentElement.dataset.pc;
  for (const hear of listeners) hear();
}

async function load() {
  const before = ++revision;
  try {
    const saved = localStorage.getItem(key);
    const value = saved && (await import("./parts.ts")).readChoice(JSON.parse(saved));
    if (revision === before) change(value || null);
  } catch {
    // When storage is off the choice lasts until reload.
    if (!current) delete document.documentElement.dataset.pc;
  }
}
/** For whoever must not begin without it: it is there as soon as the browser has read it. */
let known: Promise<void> | undefined;
export const computerNow = async () => {
  await known;
  return current;
};
if (typeof window !== "undefined") {
  known = load();
  window.addEventListener("storage", (e) => {
    if (!e.key || e.key === key) void load();
  });
}

/** Without a computer the filter is off, and somebody's own parts wait for the next time. */
export function choose(value: Choice | null) {
  const own = current?.own;
  change(value);
  try {
    if (value) localStorage.setItem(key, JSON.stringify({ kind: value.kind, parts: value.parts, own: value.own }));
    else {
      if (own) localStorage.setItem(APART, JSON.stringify(own));
      localStorage.removeItem(key);
    }
  } catch {
    // Still available in this tab.
  }
}
/** What belongs to the computer didn't load. Then this page goes on without one, and the choice is still there for the next. */
export const goesWithout = () => change(null);

function subscribe(hear: () => void) {
  listeners.add(hear);
  return () => void listeners.delete(hear);
}
export const useComputer = () => useSyncExternalStore(subscribe, () => current, () => null);

/** The three numbers, and nothing else of the choice, go in the body. */
export function ask<T>(path: string, choice: Choice, signal: AbortSignal): Promise<T> {
  const { graphics, processor, memory } = choice.computer;
  return askCatalog<T>("/computer" + path, {
    method: "POST", cache: "no-store", credentials: "omit", signal,
    headers: { "Content-Type": "application/json" }, body: JSON.stringify({ graphics, processor, memory }),
  });
}
