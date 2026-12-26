import type { Library } from "../../core/steam/library.ts";
import { catalog } from "./catalog.ts";

/** Outside the remembered answers, including for the way back from a game. */
export async function askSteam(step: string, signal: AbortSignal) {
  const response = await fetch("/steam-games", { method: "POST", headers: { "x-goodplay-steam": step, "x-goodplay-catalog": catalog }, body: "", cache: "no-store", signal });
  if (response.status === 412) return { status: "changed" } as const;
  if (!response.ok) throw new Error("Steam unavailable");
  return await response.json() as Library | { login: string };
}
