/** Nobody waits longer than this for something that the page can do without. */
const PATIENCE = 1_000;

interface Remembering<Thing> {
  /** What the page shows as long as nothing is known. */
  instead: Thing;
  /** Milliseconds until it is asked for again. */
  goodFor: (thing: Thing) => number;
}

/**
 * For what every page has, and what a page can do without. It is asked for
 * once, so a page that needs nothing else from the database is there while the
 * database is slow or away.
 */
export function remember<Thing>(ask: () => Promise<Thing>, { instead, goodFor }: Remembering<Thing>): () => Promise<Thing> {
  let last: { thing: Thing; until: number } | null = null;
  let asking: Promise<Thing> | null = null;
  const askAgain = () => (asking ??= ask()
    .then((thing) => {
      last = { thing, until: performance.now() + goodFor(thing) };
      return thing;
    })
    .catch(() => last?.thing ?? instead)
    .finally(() => (asking = null)));
  return async () => {
    if (last && performance.now() < last.until) return last.thing;
    const asked = askAgain();
    let timer: NodeJS.Timeout | undefined;
    const tooLate = new Promise<Thing>((resolve) => {
      timer = setTimeout(() => resolve(last?.thing ?? instead), PATIENCE);
    });
    return Promise.race([asked, tooLate]).finally(() => clearTimeout(timer));
  };
}
