import type { MouseEvent } from "react";
import { Icon } from "../icons";

/** Closed lashes over a cover that would give a story away. Whoever presses them sees the game. */
export function Unveil({ isShut, onLift }: { isShut: boolean; onLift: () => void }) {
  const lift = ({ currentTarget, detail }: MouseEvent<HTMLButtonElement>) => {
    const tile = currentTarget.parentElement?.querySelector<HTMLElement>(".tile");
    onLift();
    // With the keyboard one goes on from the game.
    if (detail === 0) requestAnimationFrame(() => tile?.focus({ preventScroll: true }));
  };
  return (
    <button type="button" className="unveil" data-open={isShut ? undefined : ""} aria-label="Show a hidden game" onClick={lift} data-stop="">
      <svg viewBox="0 0 48 24" aria-hidden="true">
        <path d="M6 5q18 13 36 0M10.500 8.500 7.500 13M17 11.200l-1.700 5.300M24 12.200v5.800M31 11.200l1.700 5.300M37.500 8.500l3 4.500" />
      </svg>
    </button>
  );
}

/** For all covers at once, as the eye on the planet. */
export function ShowAll({ isAll, onPress }: { isAll: boolean; onPress: () => void }) {
  return (
    <button type="button" className="pill show-veiled" onClick={onPress} data-stop="">
      <Icon name={isAll ? "eyeOff" : "eye"} />
      {isAll ? "Hide all" : "Show all"}
    </button>
  );
}
