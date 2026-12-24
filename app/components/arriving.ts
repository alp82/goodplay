import { useCallback, useEffect, useState } from "react";
import { flushSync } from "react-dom";
import { isRealWidth, pictureAddress, type PictureSize } from "../../core/pictures/address.ts";

/** Milliseconds until a picture that didn't come is asked for again, by the page itself. The last one is later than IGDB is left alone for (`core/pictures/client.ts`). */
const AGAIN_AFTER = [4_000, 12_000, 40_000];

/**
 * How often a picture was asked for again. A page that has got a stand-in once
 * is given the same one for the same address, whatever the server would say
 * now. So another try has another address. Stays empty on the server.
 */
const again = new Map<string, number>();

/** Where a picture is, for everything that a page shows. */
export function addressOf(imageId: string, size: PictureSize): string {
  const tries = again.get(imageId);
  return pictureAddress(imageId, size) + (tries ? `?again=${tries}` : "");
}

/** Whether it is the picture, and not what stands in for one or nothing at all. */
const isReal = (image: HTMLImageElement): boolean => isRealWidth(image.naturalWidth);

type State = "shown" | "waiting" | "failed";
/** What a browser chooses the size from. The address comes last, because with it the browser begins. */
export interface Choice {
  sizes?: string;
  srcset?: string;
  src: string;
}

interface Arriving {
  state: State;
  /** For the `<img>`. */
  on: { ref: (image: HTMLImageElement | null) => void; onLoad: (event: { currentTarget: HTMLImageElement }) => void; onError: () => void };
}

/**
 * Whether a picture is there. One that didn't come is asked for again out of
 * sight, and shows as soon as it is there. `choose` gives its addresses.
 */
export function useArriving(imageId: string, choose: (imageId: string) => Choice, onCome?: (image: HTMLImageElement) => void): Arriving {
  const [known, setKnown] = useState<{ of: string; state: State }>({ of: imageId, state: "shown" });
  const state = known.of === imageId ? known.state : "shown";
  const say = useCallback((next: State) => setKnown((before) => (before.of === imageId && before.state === next ? before : { of: imageId, state: next })), [imageId]);
  const look = useCallback((image: HTMLImageElement) => {
    if (isReal(image)) onCome?.(image);
    say(isReal(image) ? "shown" : "failed");
  }, [say, onCome]);
  // The server can't know whether a picture is there already. Only one that isn't fades in.
  const ref = useCallback((image: HTMLImageElement | null) => {
    if (image?.complete) look(image);
    else if (image) say("waiting");
  }, [say, look]);
  const hasFailed = state === "failed";
  useEffect(() => (hasFailed ? askAgain(imageId, choose, () => say("shown")) : undefined), [hasFailed, imageId, choose, say]);
  // At once, or the browser could draw a torn picture for one frame.
  const onError = () => flushSync(() => say("failed"));
  return { state, on: { ref, onLoad: ({ currentTarget }) => look(currentTarget), onError } };
}

/** Gives what stops it. */
function askAgain(imageId: string, choose: (imageId: string) => Choice, done: () => void): () => void {
  const asked = new Image();
  let tries = 0;
  let timer: ReturnType<typeof setTimeout>;
  const ask = () => {
    again.set(imageId, (again.get(imageId) ?? 0) + 1);
    Object.assign(asked, choose(imageId));
  };
  const wait = () => {
    if (tries < AGAIN_AFTER.length) timer = setTimeout(ask, AGAIN_AFTER[tries++]);
  };
  asked.onload = asked.onerror = () => (isReal(asked) ? done() : wait());
  wait();
  return () => {
    clearTimeout(timer);
    asked.onload = asked.onerror = null;
  };
}
