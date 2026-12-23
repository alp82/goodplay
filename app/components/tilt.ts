import { useEffect, useRef } from "react";

/** How a card lies when nobody touches it, in degrees. Its thick edge shows on the left and below. */
const REST = { x: 12, y: 19 };
/** How far it turns after a pointer. */
const REACH = { x: 15, y: 21 };
/** A light card on a soft spring: it follows quickly and settles after one small swing. */
const [STIFFNESS, DAMPING] = [150, 17];
const STEP = 1 / 240;

export interface Tilt {
  /** Turns it, from -1 to 1 in each direction. `null` lets it lie again. */
  toward(place: { x: number; y: number } | null): void;
  /** Something lands on it, so it gives way and comes back. */
  push(speed: { x: number; y: number }): void;
}

/**
 * Turns the card that `find` returns, and moves the light on it: the shine
 * stays where the lamp is while the card turns below it. A spring moves it,
 * so it can be turned back at any moment. For less motion it lies still.
 * `top` changes with the card.
 */
export function useTilt(find: () => HTMLElement | null, top: number): Tilt {
  const state = useRef({ x: REST.x, y: REST.y, vx: 0, vy: 0, toX: REST.x, toY: REST.y, frame: 0, before: 0 });
  const tilt = useRef<Tilt>({
    toward(place) {
      const now = state.current;
      now.toX = place ? REST.x * 0.55 - place.y * REACH.x : REST.x;
      now.toY = place ? REST.y * 0.55 + place.x * REACH.y : REST.y;
      wake();
    },
    push(speed) {
      state.current.vx += speed.x;
      state.current.vy += speed.y;
      wake();
    },
  });

  function wake() {
    const now = state.current;
    if (now.frame || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    now.before = performance.now();
    now.frame = requestAnimationFrame(turn);
  }

  function turn(time: number) {
    const now = state.current;
    now.frame = 0;
    // After a pause, such as another tab, it goes on from where it was.
    for (let left = Math.min((time - now.before) / 1000, 0.05); left > 0; left -= STEP) {
      const step = Math.min(left, STEP);
      now.vx += (STIFFNESS * (now.toX - now.x) - DAMPING * now.vx) * step;
      now.vy += (STIFFNESS * (now.toY - now.y) - DAMPING * now.vy) * step;
      now.x += now.vx * step;
      now.y += now.vy * step;
    }
    now.before = time;
    const card = find();
    if (!card) return;
    paint(card, now);
    const still = Math.abs(now.toX - now.x) + Math.abs(now.toY - now.y) < 0.02 && Math.abs(now.vx) + Math.abs(now.vy) < 0.05;
    if (!still) now.frame = requestAnimationFrame(turn);
  }

  // The next card starts as it lay in the stack, and then turns to where the mouse still is.
  useEffect(() => {
    const now = state.current;
    Object.assign(now, { x: REST.x, y: REST.y, vx: 0, vy: 0 });
    if (now.toX !== REST.x || now.toY !== REST.y) wake();
    return () => {
      cancelAnimationFrame(now.frame);
      now.frame = 0;
    };
  }, [top]);

  return tilt.current;
}

function paint(card: HTMLElement, { x, y }: { x: number; y: number }) {
  const [body, shine, glint] = [".card-body", ".card-shine", ".card-glint"].map((part) => card.querySelector<HTMLElement>(part));
  if (body) body.style.transform = `perspective(calc(var(--card) * 6.5)) rotateX(${x.toFixed(2)}deg) rotateY(${y.toFixed(2)}deg)`;
  // In percent of the light itself, which is twice as wide and high as the card.
  if (shine) shine.style.transform = `translate(${(-y * 1.1).toFixed(2)}%, ${(x * 0.9).toFixed(2)}%)`;
  if (glint) glint.style.transform = `translate(${(-y * 1.3).toFixed(2)}%, ${(x * 1.5).toFixed(2)}%)`;
}
