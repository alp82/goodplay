import { catalog } from "./catalog.ts";
import { useEffect, useState } from "react";
import type { TasteForm } from "../../core/taste/verdicts.ts";
import type { Answers } from "../routes/taste";
import { remembered } from "./remembered.ts";

/**
 * Sends the form along with a question. It goes in the body, so it is in no
 * address, no log and no history.
 */
async function ask<What extends keyof Answers>(what: What, question: string, signal: AbortSignal): Promise<Answers[What]> {
  const response = await fetch(`/taste/${what}`, { method: "POST", headers: { "content-type": "application/json", "x-goodplay-catalog": catalog }, body: question, cache: "no-store", signal });
  if (!response.ok) throw new Error(`The server answered with ${response.status}`);
  return (await response.json()) as Answers[What];
}

/** Asks once, for whatever happens outside of a component. */
export const askOnce = <What extends keyof Answers>(what: What, form: TasteForm, more: Record<string, unknown>, signal: AbortSignal) => ask(what, questionOf(form, more), signal);

/** The question as it is sent. The names of the games stay here, because the server knows them by their ids, and so does the time of a correction. */
function questionOf({ leant: _, states, ...form }: TasteForm, more: Record<string, unknown>): string {
  return JSON.stringify({
    ...more, form: { ...form, games: form.games.map(({ id, verdict, at }) => ({ id, verdict, at })), ...(states && { states: states.map(({ id, state, at }) => ({ id, state, at })) }) },
  });
}

/** The last few answers, so that whoever comes back finds the page as they left it. */
const MOST_KNOWN = 12;
/** An answer that is here already, for whoever can begin with it. */
export const answerKnown = <What extends keyof Answers>(what: What, form: TasteForm, more: Record<string, unknown>) => remembered.known.get(keyOf(what, questionOf(form, more))) as Answers[What] | undefined;
const keyOf = (what: string, question: string) => `${what} ${question}`;

export interface Answered<T> {
  /** The newest answer there is. While another one is on its way, this is still the one before. */
  data: T | undefined;
  /** The question that `data` answers. */
  asked: string | null;
  waiting: boolean;
  failed: boolean;
  again: () => void;
}

/** Asks anew whenever the form or the question changes. Null asks nothing. */
export function useAnswer<What extends keyof Answers>(what: What, form: TasteForm | null, more: Record<string, unknown> = {}): Answered<Answers[What]> {
  const { known } = remembered;
  const question = form === null ? null : questionOf(form, more);
  const key = question === null ? null : keyOf(what, question);
  const [answer, setAnswer] = useState<{ known: typeof known; key: string; data: Answers[What] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  if (answer && answer.known !== known) setAnswer(null);
  // What was found in the memory is also what stays while the next answer is on its way.
  if (key !== null && answer?.key !== key && known.has(key)) setAnswer({ known, key, data: known.get(key) as Answers[What] });

  useEffect(() => {
    if (question === null || key === null || failed === key || known.has(key)) return;
    const stop = new AbortController();
    ask(what, question, stop.signal).then(
      (data) => {
        if (stop.signal.aborted) return;
        known.set(key, data);
        if (known.size > MOST_KNOWN) known.delete(known.keys().next().value!);
        setAnswer({ known, key, data });
      },
      () => {
        if (!stop.signal.aborted) setFailed(key);
      },
    );
    return () => stop.abort();
  }, [what, question, key, failed, known]);

  const again = () => setFailed(null);
  if (key === null || answer === null) return { data: undefined, asked: null, waiting: key !== null && failed !== key, failed: key !== null && failed === key, again };
  const isAnswered = answer.key === key;
  return { data: answer.data, asked: answer.key, waiting: !isAnswered && failed !== key, failed: !isAnswered && failed === key, again };
}

/** Outside the remembered answers, including for the way back from a game. */
export async function askSteam(step: string, signal: AbortSignal) {
  const response = await fetch("/steam-games", { method: "POST", headers: { "x-goodplay-steam": step, "x-goodplay-catalog": catalog }, body: "", cache: "no-store", signal });
  if (response.status === 412) return { status: "changed" } as const;
  if (!response.ok) throw new Error("Steam unavailable");
  return await response.json() as import("../../core/steam/library.ts").Library | { login: string };
}
