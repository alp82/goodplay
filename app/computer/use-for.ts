import { useEffect, useState } from "react";
import { asksUntil } from "../word-planet/quietly.ts";
import type { Choice } from "./parts.ts";
import { ask, useComputer } from "./store.ts";

interface Held {
  pc: Choice;
  path: string;
  answer: unknown;
}
/** The last answer, for whoever comes back. */
let last: Held | null = null;

/**
 * What a page shows for somebody's computer, or null as long as there is none or nothing for it yet.
 * What stood there for the address before stays until the next is there, and a question without an answer is asked again.
 * `shown` is the address that it belongs to.
 * `by` brings it another way than by its address, and has to stay the same as long as the question does.
 */
export function useForComputer<Answer>(path: string, by?: ((pc: Choice, signal: AbortSignal) => Promise<Answer>) | null): { own: Answer | null; shown: string; waits: boolean } {
  const pc = useComputer();
  const [held, hold] = useState<Held | null>(() => (last?.path === path ? last : null));
  if (!pc && held) hold(null);
  const isHere = held?.pc === pc && held?.path === path;
  useEffect(() => {
    if (!pc || isHere) return;
    const stop = new AbortController();
    const { signal } = stop;
    asksUntil(() => (by ? by(pc, signal) : ask<Answer>(path, pc, signal)), signal).then((answer) => signal.aborted || hold((last = { pc, path, answer })), () => {});
    return () => stop.abort();
  }, [pc, path, by, isHere]);
  // What was for another page says nothing here.
  const isSame = pc !== null && held !== null && held.path.split("?")[0] === path.split("?")[0];
  return { own: isSame ? (held.answer as Answer) : null, shown: isSame ? held.path : path, waits: pc !== null && !isHere };
}
