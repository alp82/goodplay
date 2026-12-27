import { useEffect, useState } from "react";
import type { Hanging } from "../charts/charts.server.ts";
import type { Choice } from "./parts.ts";
import type { Held } from "./results";

interface Usual {
  path: string;
  /** What hangs there without a computer. */
  hungFor: string;
  /** Somebody goes back, and finds the page where they left it. */
  isBack: boolean;
}
interface Own {
  held: Held | null;
  hold: (change: (now: Held | null) => Held | null) => void;
  /** Whether the page is for this computer, or shows nothing yet, because what it has is for none. */
  state?: "here" | "waits";
  hungFor: string;
  /** Which computer it is for. */
  name?: string;
  /** What stands around the list comes from its games. So with a computer it is for that one, too. */
  around?: Omit<Hanging, "rest" | "found"> & { found: Omit<Hanging["found"], "games"> & Pick<Held["batches"][number], "games"> };
}

/** Whoever comes back from a game finds the list as long as it was. */
let last: Held | null = null;

/** The games in Top games for somebody's computer. */
export function useOwn(pc: Choice | null, { path, hungFor, isBack }: Usual): Own {
  const [held, hold] = useState(() => (isBack && last?.path === path && last.pc === pc ? last : null));
  useEffect(() => void (last = held ?? last), [held]);
  // Whoever chooses a computer here sees the games for none until theirs come. Whoever has chosen it before never sees those.
  const [isKnown, know] = useState(pc !== null);
  if (!pc && held) hold(null);
  if (!pc && isKnown) know(false);
  if (!pc || !held) return { held: null, hold, hungFor, ...(pc && isKnown && { state: "waits" }) };
  const name = held.pc.parts.join();
  const own = { held, hold, hungFor: `${held.path} ${name}` };
  const [first] = held.batches;
  if (!first?.around) return { ...own, state: "waits" };
  return { ...own, state: "here", name, around: { ...first.around, found: { ...first.around.found, games: first.games } } };
}
