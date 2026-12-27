import { APART, choose } from "./store.ts";

/** The parts of "My computer" from before the filter was off. Whoever uses them checks them first. */
export function partsApart(): unknown {
  try {
    return JSON.parse(localStorage.getItem(APART) ?? "null");
  } catch {
    return null;
  }
}

export function forget() {
  choose(null);
  try {
    localStorage.removeItem(APART);
  } catch {
    // Nothing was stored.
  }
}
