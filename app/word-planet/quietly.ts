import { isRouteErrorResponse } from "react-router";

/** Milliseconds until it asks again, and at most so many when that doesn't help either. */
const [AGAIN, AT_MOST] = [2_000, 15_000];

/** Whether another try can help: the server is busy, or nobody hears it. A page that leads elsewhere or isn't there is an answer. */
const canPass = (error: unknown): boolean => !(error instanceof Response) && !(isRouteErrorResponse(error) && error.status < 500);

/** For so long, or until the browser is back online. */
const waits = (time: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const over = new AbortController();
    const timer = setTimeout(() => (over.abort(), resolve()), time);
    addEventListener("online", () => (over.abort(), clearTimeout(timer), resolve()), { signal: over.signal });
    signal.addEventListener("abort", () => (over.abort(), clearTimeout(timer), reject(signal.reason as Error)), { signal: over.signal });
  });

/** Whoever goes on the planet has it in front of them, whatever the server says. So it asks again until there is an answer, or somebody goes elsewhere. */
export async function askQuietly<Answer>(ask: () => Promise<Answer>, signal: AbortSignal): Promise<Answer> {
  return document.querySelector("[data-planet] .word-planet") ? asksUntil(ask, signal) : ask();
}

/** The same wherever somebody is. */
export async function asksUntil<Answer>(ask: () => Promise<Answer>, signal: AbortSignal): Promise<Answer> {
  for (let time = AGAIN; ; time = Math.min(time * 2, AT_MOST)) {
    try {
      return await ask();
    } catch (error) {
      if (signal.aborted || !canPass(error)) throw error;
    }
    await waits(time, signal);
  }
}
