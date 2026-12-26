import { smooth } from "./play.ts";

/** Everything that a hand can do here and that nobody can see beforehand. */
export type Kind = "words" | "lands" | "areas" | "wall" | "nearer" | "join" | "part" | "throw" | "marks";
interface Known {
  /** Browsers also keep kinds that have no hint any more. */
  did: string[];
  shown: Partial<Record<Kind, number>>;
}
const KEPT = "goodplay.hands";
/** Whoever has seen one so often and never did it doesn't want it. */
const MOST = 2;
/** So long nothing at all may happen before the first one, in milliseconds. At the same place each next one waits twice as long as the one before it. */
const WAITS = 7_000;
/** It swells, is there, and fades. */
const [COMES, STAYS, GOES] = [1_300, 900, 1_700];
/** Whatever somebody does takes it away in so many milliseconds. */
const LEAVES = 300;

function known(): Known {
  try {
    const kept = JSON.parse(localStorage.getItem(KEPT) ?? "") as Known;
    if (Array.isArray(kept.did) && kept.shown) return kept;
  } catch {
    // Then nothing was ever shown.
  }
  return { did: [], shown: {} };
}

/** When to show what a hand can do, and how much of that is there. It is only light: what can be turned lights up as under a pointer, its edge shines, and arrows lie beside it (ways.ts). Nothing ever moves for it. Whoever has done it never sees it again. */
export class Hints {
  /** Whether a finger does it, and not a mouse. */
  readonly isTouch: boolean;
  #known = known();
  #now: { kind: Kind; t: number; hasCome: boolean } | null = null;
  /** For how long it has been going, because somebody is there, or null. */
  #gone: number | null = null;
  /** For how long nothing has happened. */
  #quiet = 0;
  /** Nobody has done anything since the last one, so none follows. */
  #isAlone = false;
  /** Where the last one was, and how many came there. */
  #place = "";
  #many = 0;
  /** How much of it is there, from 0 to 1. */
  part = 0;
  /** How much of the sign for coming nearer is there (nearer.ts), from 0 to 1. */
  sign = 0;

  constructor(isTouch: boolean) {
    this.isTouch = isTouch;
  }
  get speaks(): Kind | null {
    return this.#now?.kind ?? null;
  }
  /** How much something lights up by itself now, from 0 to 1. */
  of(kind: Kind): number {
    return this.speaks === kind ? this.part : 0;
  }
  #keep(): void {
    try {
      localStorage.setItem(KEPT, JSON.stringify(this.#known));
    } catch {
      // Without room it is forgotten with the page.
    }
  }
  /** Whether somebody has done it already. */
  knows(kind: Kind): boolean {
    return this.#known.did.includes(kind);
  }
  /** Somebody has done it. */
  did(kind: Kind): void {
    if (this.knows(kind)) return;
    this.#known.did.push(kind);
    this.#keep();
  }
  #times(kind: Kind): number {
    return this.knows(kind) ? MOST : (this.#known.shown[kind] ?? 0);
  }

  /** Something happens, anywhere on the page. */
  touch(): void {
    [this.#quiet, this.#isAlone] = [0, false];
    if (this.#now) this.#gone ??= 0;
  }
  /** Once in every picture. `place` and `kinds`, what a hand could do there, are only asked when one may come. */
  tick(since: number, isStill: boolean, { place, kinds }: { place: () => string; kinds: () => Kind[] }): void {
    if (!isStill) this.touch();
    if (this.#now) return this.#goes(this.#now, since);
    this.#quiet += since;
    if (this.#isAlone || this.#quiet < WAITS) return;
    const here = place();
    if (here !== this.#place) [this.#place, this.#many] = [here, 0];
    if (this.#quiet < WAITS * 2 ** this.#many) return;
    // The one that was shown least, in the order in which they come.
    const [kind] = kinds().filter((one) => this.#times(one) < MOST).toSorted((a, b) => this.#times(a) - this.#times(b));
    this.#isAlone = true;
    if (kind) this.#now = { kind, t: 0, hasCome: false };
  }
  #goes(own: { kind: Kind; t: number; hasCome: boolean }, since: number): void {
    // On its way out it only gets darker, also when it was still swelling.
    if (this.#gone === null) own.t += since;
    else this.#gone += since;
    const left = this.#gone === null ? 1 : 1 - smooth(0, LEAVES, this.#gone);
    this.part = left * smooth(0, COMES, own.t) * (1 - smooth(COMES + STAYS, COMES + STAYS + GOES, own.t));
    // One that somebody took away before it was there wasn't seen.
    if (!own.hasCome && own.t >= COMES && this.#gone === null) {
      own.hasCome = true;
      this.#many += 1;
      this.#known.shown[own.kind] = this.#times(own.kind) + 1;
      this.#keep();
    }
    if (left === 0 || own.t >= COMES + STAYS + GOES) [this.#now, this.#gone, this.part, this.#quiet] = [null, null, 0, 0];
  }
}

const HAPPENS = ["pointermove", "pointerdown", "pointerup", "keydown", "wheel", "scroll", "focusin", "resize"];
/** Tells them of whatever happens on the page. They only listen, and everything goes on to where it was meant for. */
export function hearAll(hints: Hints): () => void {
  const stop = new AbortController();
  let at = "";
  const happens = (event: Event) => {
    if (event.type === "pointermove") {
      // A browser also tells of a mouse that lies still, when something below it changes.
      const { clientX, clientY } = event as PointerEvent;
      const now = `${clientX} ${clientY}`;
      if (now === at) return;
      at = now;
    }
    hints.touch();
  };
  for (const what of HAPPENS) addEventListener(what, happens, { capture: true, passive: true, signal: stop.signal });
  return () => stop.abort();
}
