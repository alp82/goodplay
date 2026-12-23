import { type CSSProperties, type KeyboardEvent, type PointerEvent, useRef } from "react";
import { type Amount, type Labels, leadIn, scaleOf, turned, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { Icon } from "../icons";
import { noteTouch } from "./flow";

interface WordProps {
  wish: Wish;
  /** There is a game to compare with, so it is "more puzzles" and not "puzzles". */
  compared: boolean;
  labels: Labels;
  /** Another word follows. */
  goesOn: boolean;
  onTurn: (key: string, amount: Amount) => void;
  onDrop: (key: string) => void;
}

/** So far a word is pulled for one more size. */
const PULL = 64;
const STEPS: Record<string, number> = { ArrowRight: 1, ArrowUp: 1, "+": 1, ArrowLeft: -1, ArrowDown: -1, "-": -1 };

/**
 * One word of the sentence. The bigger it is, the more of it. It grows when
 * somebody pulls it to the right, and pulled to the left it shrinks until it
 * is crossed out.
 */
export function Word({ wish, compared, labels, goesOn, onTurn, onDrop }: WordProps) {
  const grip = useRef<HTMLButtonElement>(null);
  const pull = useRef<{ from: number; amount: Amount; id: number; moved: boolean } | null>(null);
  const scale = scaleOf(wish.key);
  const lead = leadIn(wish, compared);
  const word = wordFor(wish.key, labels);

  const turn = (steps: number) => onTurn(wish.key, turned(wish, steps));
  const byHand = (steps: number) => {
    noteTouch(true);
    turn(steps);
  };

  const down = (event: PointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0 || pull.current) return;
    pull.current = { from: event.clientX, amount: wish.amount, id: event.pointerId, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const move = (event: PointerEvent<HTMLButtonElement>) => {
    const held = pull.current;
    if (!held || held.id !== event.pointerId) return;
    const way = event.clientX - held.from;
    if (Math.abs(way) > 6) held.moved = true;
    if (!held.moved) return;
    const first = scale.indexOf(held.amount);
    const steps = Math.min(scale.length - 1 - first, Math.max(-first, Math.round(way / PULL)));
    const amount = scale[first + steps]!;
    // Between two sizes the word stretches with the finger, and past the last one it hardly gives way.
    const rest = way - steps * PULL;
    const past = (first + steps === scale.length - 1 && rest > 0) || (first + steps === 0 && rest < 0);
    grip.current!.style.scale = String(1 + (rest / PULL) * (past ? 0.03 : 0.16));
    if (amount !== wish.amount) {
      noteTouch(true);
      onTurn(wish.key, amount);
    }
  };
  const up = (event: PointerEvent<HTMLButtonElement>) => {
    const held = pull.current;
    if (!held || held.id !== event.pointerId) return;
    pull.current = null;
    grip.current!.style.scale = "";
    // Safari doesn't focus what is tapped, and the buttons below a word come with the focus.
    if (!held.moved) event.currentTarget.focus();
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "Delete" || event.key === "Backspace") {
      event.preventDefault();
      onDrop(wish.key);
    }
    const steps = STEPS[event.key];
    if (!steps || event.altKey || event.ctrlKey || event.metaKey) return;
    event.preventDefault();
    noteTouch(false);
    turn(steps);
  };

  const at = scale.indexOf(wish.amount);
  return (
    <li className="word" data-amount={wish.amount} style={{ "--letters": word.length } as CSSProperties}>
      {lead && (
        <span className="lead" data-flow={`${wish.key} lead`} aria-hidden="true">
          {lead}
        </span>
      )}
      <button
        ref={grip}
        type="button"
        className="grip"
        role="slider"
        aria-label={word}
        aria-valuemin={0}
        aria-valuemax={scale.length - 1}
        aria-valuenow={at}
        aria-valuetext={wishText(wish, compared, labels)}
        data-flow={wish.key}
        data-scales=""
        data-stop=""
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onKeyDown={press}
      >
        {word}
        {goesOn && <span className="comma" aria-hidden="true">,</span>}
      </button>
      <span className="turner">
        <button type="button" onClick={() => byHand(-1)} disabled={at === 0} aria-label={`Less: ${word}`} tabIndex={-1}>
          <Icon name="minus" />
        </button>
        <button type="button" onClick={() => byHand(1)} disabled={at === scale.length - 1} aria-label={`More: ${word}`} tabIndex={-1}>
          <Icon name="plus" />
        </button>
        <button
          type="button"
          onClick={() => {
            noteTouch(true);
            onDrop(wish.key);
          }}
          aria-label={`Take away: ${word}`}
          tabIndex={-1}
        >
          <Icon name="close" />
        </button>
      </span>
    </li>
  );
}
