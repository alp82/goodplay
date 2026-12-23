import { type CSSProperties, type KeyboardEvent, type MouseEvent, type PointerEvent, useRef } from "react";
import { type Amount, type Labels, leadIn, scaleOf, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { Icon } from "../icons";

interface WordProps {
  wish: Wish;
  /** There is a game to compare with, so it is "more puzzles" and not "puzzles". */
  compared: boolean;
  labels: Labels;
  /** Another word follows. */
  goesOn: boolean;
  /** So many sizes bigger, or smaller below zero. */
  onTurn: (key: string, steps: number) => void;
  onSet: (key: string, amount: Amount) => void;
  onDrop: (key: string) => void;
}

/** So far a word is pulled for one more size. */
const PULL = 64;
/** So far the buttons stay away from the edge of the screen. */
const EDGE = 8;
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, "+": 1, ArrowLeft: -1, ArrowDown: -1, "-": -1 };
/** The focus stays on the slider. A button that took it would lose it at the end of the scale, and all three would be gone. */
const keepFocus = (event: MouseEvent) => event.preventDefault();
/** The keyboard has the slider for this. */
const button = { type: "button", tabIndex: -1, onMouseDown: keepFocus } as const;

/**
 * One word of the sentence. The bigger it is, the more of it. It grows when
 * somebody pulls it to the right, and pulled to the left it shrinks until it
 * is crossed out. For the keyboard and a screen reader it is a slider.
 */
export function Word({ wish, compared, labels, goesOn, onTurn, onSet, onDrop }: WordProps) {
  const grip = useRef<HTMLSpanElement>(null);
  const slider = useRef<HTMLInputElement>(null);
  const pull = useRef<{ from: number; first: number; amount: Amount; id: number; moved: boolean } | null>(null);
  const pulled = useRef(false);
  const scale = scaleOf(wish.key);
  const at = scale.indexOf(wish.amount);
  const lead = leadIn(wish, compared);
  const word = wordFor(wish.key, labels);
  const turner = useRef<HTMLSpanElement>(null);
  /** The buttons end where the word ends. A short word at the edge of the screen has too little room for them. */
  const makeRoom = () => {
    turner.current!.style.right = "";
    const out = EDGE - turner.current!.getBoundingClientRect().left;
    if (out > 0) turner.current!.style.right = `${-out}px`;
  };

  const down = (event: PointerEvent<HTMLSpanElement>) => {
    if (event.button !== 0 || pull.current) return;
    pull.current = { from: event.clientX, first: at, amount: wish.amount, id: event.pointerId, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLSpanElement>) => {
    const held = pull.current;
    if (!held || held.id !== event.pointerId) return;
    const way = event.clientX - held.from;
    if (Math.abs(way) > 6) held.moved = true;
    if (!held.moved) return;
    const steps = Math.min(scale.length - 1 - held.first, Math.max(-held.first, Math.round(way / PULL)));
    const amount = scale[held.first + steps]!;
    // Between two sizes the word stretches with the finger, and past the last one it hardly gives way.
    const rest = way - steps * PULL;
    const past = (held.first + steps === scale.length - 1 && rest > 0) || (held.first + steps === 0 && rest < 0);
    grip.current!.style.scale = String(1 + (rest / PULL) * (past ? 0.03 : 0.16));
    if (amount === held.amount) return;
    held.amount = amount;
    onSet(wish.key, amount);
  };
  const up = (event: PointerEvent<HTMLSpanElement>) => {
    const held = pull.current;
    if (!held || held.id !== event.pointerId) return;
    pull.current = null;
    pulled.current = held.moved;
    grip.current!.style.scale = "";
  };
  /**
   * The buttons below a word come with the focus, and not before the tap is
   * over: Safari gives a tap to the nearest button there is when the finger
   * leaves, and the first tap on a word would already change it.
   */
  const open = () => {
    if (!pulled.current) slider.current!.focus({ preventScroll: true });
  };
  const press = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const steps = STEPS[event.key];
    if (steps) onTurn(wish.key, steps);
    else if (event.key === "Delete" || event.key === "Backspace") onDrop(wish.key);
    else return;
    event.preventDefault();
  };

  return (
    <li className="word" data-word={wish.key} data-amount={wish.amount} style={{ "--letters": word.length } as CSSProperties}>
      {lead && (
        <span className="lead" data-flow={`${wish.key} lead`} aria-hidden="true">
          {lead}
        </span>
      )}
      <span
        ref={grip}
        role="presentation"
        className="grip"
        data-flow={wish.key}
        data-scales=""
        onPointerEnter={makeRoom}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onMouseDown={keepFocus}
        onClick={open}
      >
        <span aria-hidden="true">{word}</span>
        {goesOn && (
          <span className="comma" aria-hidden="true">
            ,
          </span>
        )}
        <input
          ref={slider}
          type="range"
          min={0}
          max={scale.length - 1}
          value={at}
          onChange={(event) => onSet(wish.key, scale[Number(event.target.value)]!)}
          onKeyDown={press}
          onFocus={makeRoom}
          aria-label={word}
          aria-valuetext={wishText(wish, compared, labels)}
          data-stop=""
        />
      </span>
      <span ref={turner} className="turner">
        <button {...button} data-turn="less" onClick={() => onTurn(wish.key, -1)} disabled={at === 0} aria-label={`Less: ${word}`}>
          <Icon name="minus" />
        </button>
        <button {...button} data-turn="more" onClick={() => onTurn(wish.key, 1)} disabled={at === scale.length - 1} aria-label={`More: ${word}`}>
          <Icon name="plus" />
        </button>
        <button {...button} data-turn="away" onClick={() => onDrop(wish.key)} aria-label={`Take away: ${word}`}>
          <Icon name="close" />
        </button>
      </span>
    </li>
  );
}
