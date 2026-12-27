import { type CSSProperties, useLayoutEffect, useRef } from "react";
import { Icon } from "../icons";
import { wantsStillness } from "./flow";
import * as say from "../../texts/feel.ts";

/** A word that somebody has open on the planet, or keeps in its sky. */
export interface Offered {
  key: string;
  text: string;
  color: string;
  /** Where it stands on the planet, by its middle, and how large its letters are there. */
  from: { x: number; y: number; size: number };
}

/** It rises out of its word first, and then goes over into the line. */
const COMES = { duration: 640, easing: "cubic-bezier(0.3, 0.7, 0.1, 1)" };
/** So much later each further word sets off, in milliseconds. */
const APART = 70;

/** What could be the beginning of the sentence, where the sentence begins. One press takes all of it. */
export function Offer({ words, onTake }: { words: Offered[]; onTake: () => void }) {
  const long = words.reduce((sum, { text }) => sum + text.length + 1, 0);
  return (
    <li className="line-offered" style={{ "--long": long } as CSSProperties}>
      <button type="button" className="line-grip" aria-label={say.add(words.map(({ text }) => text))} onClick={onTake} data-stop="" style={{ "--area": words[0]!.color } as CSSProperties}>
        <Icon name="plus" />
        {words.map((word, at) => <Coming key={word.key} word={word} wait={at * APART} />)}
      </button>
    </li>
  );
}

/** One of them. It comes over once from where it stood on the planet, and then stays, whoever else comes. */
function Coming({ word: { key, text, color, from }, wait }: { word: Offered; wait: number }) {
  const own = useRef<HTMLSpanElement>(null);
  const start = useRef({ ...from, wait });
  useLayoutEffect(() => {
    if (wantsStillness()) return;
    const element = own.current!;
    const { x, y, size, wait: delay } = start.current;
    const box = element.getBoundingClientRect();
    const large = size / parseFloat(getComputedStyle(element).fontSize);
    // What stands outside of the window comes from its edge.
    const dx = Math.min(innerWidth, Math.max(0, x)) - (box.left + box.width / 2);
    const dy = Math.max(0, Math.min(box.top, y)) - (box.top + box.height / 2);
    const flight = element.animate([{ opacity: 0, transform: `translate(${dx}px, ${dy}px) scale(${large})` }, { opacity: 1, offset: 0.22 }, { transform: "none" }], { ...COMES, delay, fill: "backwards" });
    return () => flight.cancel();
  }, []);
  return <span ref={own} className="line-own" data-flow={key} style={{ "--area": color } as CSSProperties}>{text}</span>;
}
