import type { Change } from "./change.ts";
import { clamp, type Play, smooth } from "./play.ts";

/** How high it is, and how far its middle is above that of the planet: in pixels where a name in there has 46, and on a phone. */
const [HIGH, ABOVE] = [{ wide: 42, phone: 26 }, { wide: 66, phone: 26 }];
/** In a low window the planet is small against everything else. This many of those pixels it has to its edge at least, or the sign would lie on the covers. */
const ROOM = { wide: 330, phone: 130 };
/** Milliseconds in which it comes and goes. */
const TAKES = 420;
/** From this height on nothing of it is there. */
const GONE = 0.35;
/** How bright it is until a hint lights it up. */
const DIM = 0.5;

/** A mouse whose wheel rolls forward, or two fingers that go apart. */
const FINGER = '<circle cx="8" r="4.2"/><path d="m17-4 4 4-4 4"/>';
const [WHEEL, FINGERS] = [
  '<path d="m7 7 5-5 5 5"/><rect x="2" y="12" width="20" height="29" rx="10"/><path d="M12 20v5"/>',
  `<g transform="rotate(-42)"><g>${FINGER}</g><g transform="scale(-1 1)">${FINGER}</g></g>`,
];
const LINES = 'fill="none" stroke="#e9e2f7" stroke-opacity=".9" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" overflow="visible"';

/** Shows before the whole planet which gesture leads nearer, without ever moving, until somebody has gone nearer from there once, however they did it. It takes no presses, and has a place of its own above that of the name in the middle. */
export class NearerSign {
  readonly #play: Play;
  readonly #element = document.createElement("span");
  #part = 0;
  #wasAt = "";
  #wasOut = false;
  constructor(stage: HTMLElement, play: Play) {
    this.#play = play;
    const { hints: { isTouch } } = play;
    const element = this.#element;
    [element.className, element.hidden] = ["nearer-sign", true];
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, { position: "absolute", top: "0", left: "0", pointerEvents: "none" });
    element.innerHTML = `<svg viewBox="${isTouch ? "-21 -21 42 42" : "0 0 24 42"}" height="1em" ${LINES}>${isTouch ? FINGERS : WHEEL}</svg>`;
    stage.append(element);
  }
  /** Once in every picture. */
  put(since: number, { height: { at, to, asides }, look: { x, y, r, s } }: Pick<Change, "height" | "look">): void {
    const { hints, isPhone } = this.#play;
    const isOut = to === 0;
    if (this.#wasOut && !isOut) hints.did("nearer");
    this.#wasOut = isOut;
    this.#part = clamp(this.#part + (isOut && !hints.knows("nearer") ? since : -since) / TAKES, 0, 1);
    hints.sign = this.#part;
    // On a phone the names beside a thumb need the room of the planet.
    const seen = smooth(0, 1, this.#part) * (1 - smooth(0, GONE, at)) * (1 - asides);
    const light = DIM + (1 - DIM) * hints.of("nearer");
    const element = this.#element;
    element.hidden = seen < 0.01;
    if (element.hidden) return;
    (element.firstElementChild as SVGElement).style.opacity = (seen * light).toFixed(3);
    const kind = isPhone ? "phone" : "wide";
    const scale = Math.min(s, r / ROOM[kind]);
    const there = `translate(${x.toFixed(1)}px, ${(y - ABOVE[kind] * scale).toFixed(1)}px) translate(-50%, -50%)`;
    if (there === this.#wasAt) return;
    this.#wasAt = there;
    Object.assign(element.style, { transform: there, fontSize: `${(HIGH[kind] * scale).toFixed(1)}px` });
  }
  leave(): void {
    this.#element.remove();
  }
}
