import { fliesAgain, staysOnGround } from "./can-fly";

/** So many milliseconds it waits before each look whether there is a graphics card again. After the last one the page goes on without it. */
const TRIES = [300, 900, 2_800];
/** Losses that lie further apart than this have nothing to do with each other. */
const CALM = 60_000;
/** How many of them there were, also for the planets before this one, and when the last one began. A card that breaks at every start is given up. */
let [tried, last] = [0, -Infinity];

interface Loss {
  /** The painter stops. Nothing that it has on the card is good any more. */
  ends: () => void;
  /** Another one can begin, on another canvas. It can come late, too. */
  again: () => void;
  /** The card stays away, so the list is the page. */
  gone: () => void;
}
/** A start failed because the browser had taken the card away. */
class CardLost extends Error {}
/** Gives back the card of a start that failed, and says why it did. */
export function failed(gl: WebGL2RenderingContext | null, error: unknown): unknown {
  if (gl?.isContextLost()) return new CardLost();
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return error;
}

/** Whether a new canvas gets a card now. */
function isThere(): boolean {
  const gl = document.createElement("canvas").getContext("webgl2");
  const is = gl !== null && !gl.isContextLost();
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
  return is;
}

/**
 * A browser takes the graphics card away when its driver breaks, when a computer wakes up, or for another tab, and everything on it is lost. It may do so at any moment, also while a planet starts.
 *
 *   loss.hears(canvas)    from now on, on this one
 *   loss.fails(error)     the start failed. After a loss there is another one, and otherwise the page is a list at once
 *   loss.stop()           whoever gives the card back themselves has lost nothing
 */
export function hearLoss({ ends, again, gone }: Loss) {
  let canvas: HTMLCanvasElement | null = null;
  let waits: ReturnType<typeof setTimeout> | undefined;
  let isGone = false;
  const tries = () => {
    clearTimeout(waits);
    if (performance.now() - last > CALM) tried = 0;
    last = performance.now();
    waits = setTimeout(() => {
      // In a tab that nobody sees it may stay away for as long as it likes.
      if (document.hidden) return tries();
      if (tried < TRIES.length) {
        tried += 1;
        return isThere() ? comes() : tries();
      }
      ends();
      isGone = true;
      staysOnGround();
      gone();
    }, TRIES[tried] ?? TRIES[0]);
  };
  const goes = (event: Event) => {
    // Without this it never comes back.
    event.preventDefault();
    tries();
  };
  const stop = () => {
    clearTimeout(waits);
    canvas?.removeEventListener("webglcontextlost", goes);
    canvas?.removeEventListener("webglcontextrestored", comes);
    // The next painter may have more luck.
    if (isGone) fliesAgain();
    isGone = false;
  };
  const comes = () => {
    stop();
    ends();
    again();
  };
  return {
    stop,
    hears(next: HTMLCanvasElement) {
      stop();
      canvas = next;
      canvas.addEventListener("webglcontextlost", goes);
      canvas.addEventListener("webglcontextrestored", comes);
    },
    fails(error: unknown) {
      // Right after a loss a browser may not have a new card yet.
      if (error instanceof CardLost || performance.now() - last < CALM) return tries();
      stop();
      staysOnGround();
    },
  };
}
