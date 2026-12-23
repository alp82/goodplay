import { OUTSIDE_WAYS } from "../../core/accounts/ways.ts";

/** Which way somebody took in this browser before. Whoever can't remember it would end up with a second account. */
const KEY = "goodplay.last-way";
const WAYS = [...OUTSIDE_WAYS, "mail"] as const;
type Way = (typeof WAYS)[number];

export function lastWay(): Way | null {
  try {
    return WAYS.find((way) => way === localStorage.getItem(KEY)) ?? null;
  } catch {
    return null;
  }
}

export function noteWay(way: string): void {
  try {
    if (WAYS.some((one) => one === way)) localStorage.setItem(KEY, way);
  } catch {
    // This browser keeps nothing, so there is no last time either.
  }
}

/** For somebody whose account is gone. */
export function forgetWay(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing was kept.
  }
}
