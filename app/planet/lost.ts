import { fliesAgain, staysOnGround } from "./can-fly";

/** Milliseconds in which a browser gives the graphics card back that it has taken away. After that the page goes on without it. */
const GIVES_BACK = 4_000;

interface Loss {
  /** The painter stops. Nothing that it has on the card is good any more. */
  ends: () => void;
  /** Another one can begin, on another canvas. It can come late, too. */
  again: () => void;
  /** The card stays away, so the list is the page. */
  gone: () => void;
}

/** A browser takes the graphics card away when its driver breaks, when a computer wakes up, or for another tab, and everything on it is lost. */
export function hearLoss(canvas: HTMLCanvasElement, { ends, again, gone }: Loss): () => void {
  let waits: ReturnType<typeof setTimeout> | undefined;
  let isGone = false;
  const giveUp = () => {
    ends();
    isGone = true;
    staysOnGround();
    gone();
  };
  // In a tab that nobody sees it may stay away for as long as it likes.
  const wait = () => void (waits = setTimeout(() => (document.hidden ? wait() : giveUp()), GIVES_BACK));
  const goes = (event: Event) => {
    // Without this it never comes back.
    event.preventDefault();
    clearTimeout(waits);
    wait();
  };
  const stop = () => {
    clearTimeout(waits);
    canvas.removeEventListener("webglcontextlost", goes);
    canvas.removeEventListener("webglcontextrestored", comes);
    // The next painter may have more luck.
    if (isGone) fliesAgain();
    isGone = false;
  };
  const comes = () => {
    stop();
    fliesAgain();
    ends();
    again();
  };
  canvas.addEventListener("webglcontextlost", goes);
  canvas.addEventListener("webglcontextrestored", comes);
  return stop;
}
