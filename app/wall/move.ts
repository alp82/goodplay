export type Direction = "left" | "right" | "up" | "down";

export type Box = Pick<DOMRect, "left" | "top" | "right" | "bottom">;

/**
 * The cover that lies next in a direction, or null at the edge of the wall.
 * Nearest wins, and one that is straight ahead beats one that is off to the side.
 */
export function nextBox(boxes: Box[], from: number, direction: Direction): number | null {
  const here = boxes[from];
  if (!here) return null;
  let best: { index: number; distance: number } | null = null;
  boxes.forEach((there, index) => {
    if (index === from) return;
    const ahead = {
      left: here.left - there.right,
      right: there.left - here.right,
      up: here.top - there.bottom,
      down: there.top - here.bottom,
    }[direction];
    // A pixel of play, because covers sit on fractions of one.
    if (ahead < -1) return;
    const sideways = direction === "left" || direction === "right";
    const aside = sideways ? apart(here.top, here.bottom, there.top, there.bottom) : apart(here.left, here.right, there.left, there.right);
    // Among covers straight ahead, the one that starts closest to this one's start.
    const start = sideways ? Math.abs(there.top - here.top) : Math.abs(there.left - here.left);
    const distance = ahead + aside * 3 + start * 0.1;
    if (!best || distance < best.distance) best = { index, distance };
  });
  return (best as { index: number } | null)?.index ?? null;
}

/** The gap between two stretches, or 0 when they share some of it. */
function apart(from: number, to: number, otherFrom: number, otherTo: number): number {
  return Math.max(0, otherFrom - to, from - otherTo);
}
