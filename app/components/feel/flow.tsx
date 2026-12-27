import { Component, type ReactNode } from "react";
import { EASE_OUT } from "../../wall/motion.ts";
import * as say from "../../texts/frame.tsx";

export const MOVE = { duration: 300, easing: EASE_OUT };
const FLY = { duration: 420, easing: "cubic-bezier(0.32, 0.72, 0, 1)" };
/** An idea has smaller letters than the sentence, and a sign before its word. */
const [IDEA_SCALE, IDEA_SIGN] = [0.66, 32];

let touched = false;
let start: { key: string; from: DOMRect } | null = null;

/** Notes what somebody used last: a mouse or a finger, or the keyboard. */
export function watchTouch(): () => void {
  const touch = () => void (touched = true);
  const press = () => void (touched = false);
  addEventListener("pointerdown", touch, true);
  addEventListener("keydown", press, true);
  return () => {
    removeEventListener("pointerdown", touch, true);
    removeEventListener("keydown", press, true);
  };
}

/** Whether it was a mouse or a finger. */
export const isTouched = () => touched;

/** Whether a change comes from a mouse, a finger or a controller. What the keyboard does happens at once. */
export function isByHand(): boolean {
  return touched || document.documentElement.dataset.input === "controller";
}

export const wantsStillness = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Says where a word that is about to join the sentence comes from. */
export function flyFrom(key: string, from: Element) {
  start = { key, from: from.getBoundingClientRect() };
}

interface FlowProps {
  className: string;
  /** What it says. When this changes, its words move. */
  says: string;
  children: ReactNode;
}

/**
 * The sentence. When a word changes or a new one comes, the others make room.
 * Everything starts from where it is on the screen at that moment, so somebody
 * who changes a word again halfway sees no jump.
 */
export class Flow extends Component<FlowProps> {
  #list: HTMLUListElement | null = null;

  #parts() {
    return [...this.#list!.querySelectorAll<HTMLElement>("[data-flow]")];
  }

  override getSnapshotBeforeUpdate(before: FlowProps): Map<string, DOMRect> | null {
    if (before.says === this.props.says || !isByHand() || wantsStillness()) return null;
    return new Map(this.#parts().map((part) => [part.dataset.flow!, part.getBoundingClientRect()]));
  }

  override componentDidUpdate(_props: FlowProps, _state: unknown, before: Map<string, DOMRect> | null) {
    if (!before) return;
    const parts = this.#parts();
    for (const part of parts) for (const animation of part.getAnimations()) if (!(animation instanceof CSSTransition)) animation.cancel();
    const now = parts.map((part) => ({ part, box: part.getBoundingClientRect() }));
    for (const { part, box } of now) {
      const key = part.dataset.flow!;
      const old = before.get(key);
      if (old) {
        if (Math.abs(old.left - box.left) + Math.abs(old.top - box.top) < 0.5) continue;
        part.animate([{ transform: `translate(${old.left - box.left}px, ${old.top - box.top}px)` }, { transform: "none" }], MOVE);
      } else if (start?.key === key) {
        const { from } = start;
        const [x, y] = [from.left + IDEA_SIGN - box.left, from.top + (from.height - box.height * IDEA_SCALE) / 2 - box.top];
        const transformOrigin = "0 0";
        part.animate([{ transformOrigin, transform: `translate(${x}px, ${y}px) scale(${IDEA_SCALE})` }, { transformOrigin, transform: "none" }], FLY);
      } else {
        part.animate([{ opacity: 0, transform: "scale(0.95)" }, {}], MOVE);
      }
    }
    start = null;
  }

  override render() {
    return (
      <ul className={this.props.className} aria-label={say.yourSearch} ref={(list) => void (this.#list = list)}>
        {this.props.children}
      </ul>
    );
  }
}
