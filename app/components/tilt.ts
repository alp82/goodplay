/** How a card lies when nobody touches it, in degrees. Its thick edge shows on the left and below. */
const REST = { x: 12, y: 19 };
/** How far it turns after a pointer. */
const REACH = { x: 15, y: 21 };
/** A light card on a soft spring: it follows quickly and settles after one small swing. */
const [STIFFNESS, DAMPING] = [150, 17];
const STEP = 1 / 240;

export interface Tilt {
  /** From now on this card is the one that turns, from how it lay in the stack. Returns what lets go of it. */
  take(card: HTMLElement): () => void;
  /** Turns it, from -1 to 1 in each direction. `null` lets it lie again. */
  toward(place: { x: number; y: number } | null): void;
  /** Something lands on it, so it gives way and comes back. */
  push(speed: { x: number; y: number }): void;
}

/**
 * Turns the card on top, and moves the light on it: the shine stays where the
 * lamp is while the card turns below it. A spring moves it, so it can be
 * turned back at any moment. For less motion it lies still.
 */
export function createTilt(): Tilt {
  let card: HTMLElement | null = null;
  let frame = 0;
  let before = 0;
  const now = { ...REST, vx: 0, vy: 0 };
  let to: { x: number; y: number } = REST;

  const wake = () => {
    if (frame || !card || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    before = performance.now();
    frame = requestAnimationFrame(turn);
  };
  const turn = (time: number) => {
    frame = 0;
    if (!card) return;
    // After a pause, such as another tab, it goes on from where it was.
    for (let left = Math.min((time - before) / 1000, 0.05); left > 0; left -= STEP) {
      const step = Math.min(left, STEP);
      now.vx += (STIFFNESS * (to.x - now.x) - DAMPING * now.vx) * step;
      now.vy += (STIFFNESS * (to.y - now.y) - DAMPING * now.vy) * step;
      now.x += now.vx * step;
      now.y += now.vy * step;
    }
    before = time;
    paint(card, now);
    const still = Math.abs(to.x - now.x) + Math.abs(to.y - now.y) < 0.02 && Math.abs(now.vx) + Math.abs(now.vy) < 0.05;
    if (!still) frame = requestAnimationFrame(turn);
  };

  return {
    take(next) {
      card = next;
      Object.assign(now, REST, { vx: 0, vy: 0 });
      // The mouse may still be where the last card turned to.
      if (to !== REST) wake();
      return () => {
        if (card !== next) return;
        cancelAnimationFrame(frame);
        frame = 0;
        card = null;
      };
    },
    toward(place) {
      to = place ? { x: REST.x * 0.55 - place.y * REACH.x, y: REST.y * 0.55 + place.x * REACH.y } : REST;
      wake();
    },
    push(speed) {
      now.vx += speed.x;
      now.vy += speed.y;
      wake();
    },
  };
}

function paint(card: HTMLElement, { x, y }: { x: number; y: number }) {
  const [body, shine, glint] = [".card-body", ".card-shine", ".card-glint"].map((part) => card.querySelector<HTMLElement>(part));
  if (body) body.style.transform = `perspective(calc(var(--card) * 6.5)) rotateX(${x.toFixed(2)}deg) rotateY(${y.toFixed(2)}deg)`;
  // In percent of the light itself, which is twice as wide and high as the card.
  if (shine) shine.style.transform = `translate(${(-y * 1.1).toFixed(2)}%, ${(x * 0.9).toFixed(2)}%)`;
  if (glint) glint.style.transform = `translate(${(-y * 1.3).toFixed(2)}%, ${(x * 1.5).toFixed(2)}%)`;
}
