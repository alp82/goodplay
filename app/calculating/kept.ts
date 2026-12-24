import { CATALOG_KEPT_FOR } from "../../core/feel/memory.ts";

/**
 * For what is the same for every visitor and slow to make. All of them share
 * one, and nobody waits for the next: when it gets old, whoever asks still has
 * it at once, and a new one is made meanwhile. The catalog changes in a rebuild,
 * and nobody tells, so this is at most a minute behind it while people come.
 */
export function keep<Thing>(make: () => Promise<Thing>, goodFor = CATALOG_KEPT_FOR): () => Promise<Thing> {
  let last: { thing: Thing; at: number } | null = null;
  let making: Promise<Thing> | null = null;
  const makeAnew = () => (making ??= make()
    .then((thing) => {
      last = { thing, at: performance.now() };
      return thing;
    })
    .finally(() => (making = null)));
  return async () => {
    // One that began earlier may fail for a reason that is over by now, such as a locked table. Whoever joined it tries once more.
    if (!last) return making ? making.catch(makeAnew) : makeAnew();
    // The old one is still good when this fails, and the next visitor tries again.
    if (performance.now() - last.at > goodFor) makeAnew().catch(() => {});
    return last.thing;
  };
}
