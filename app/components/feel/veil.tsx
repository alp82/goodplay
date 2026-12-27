import type { MouseEvent } from "react";
import * as say from "../../texts/spoilers.ts";

/** The same eye as on the planet (`paint/veil/shaders.ts`), closed with its lashes and open. */
const CLOSED = "M6 5q18 13 36 0M10.500 8.500 7.500 13M17 11.200l-1.700 5.300M24 12.200v5.800M31 11.200l1.700 5.300M37.500 8.500l3 4.500";
const OPEN = "M6 12q18-19 36 0q-18 19-36 0ZM24 7a5 5 0 1 0 .01 0Z";

/** Closed lashes over a cover that would give a story away. Whoever presses them sees the game. */
export function Unveil({ isShut, onLift }: { isShut: boolean; onLift: () => void }) {
  const lift = ({ currentTarget, detail }: MouseEvent<HTMLButtonElement>) => {
    const tile = currentTarget.parentElement?.querySelector<HTMLElement>(".tile");
    onLift();
    // With the keyboard one goes on from the game.
    if (detail === 0) requestAnimationFrame(() => tile?.focus({ preventScroll: true }));
  };
  return (
    <button type="button" className="unveil" data-open={isShut ? undefined : ""} aria-label={say.showHidden} onClick={lift} data-stop="">
      <svg viewBox="0 0 48 24" aria-hidden="true">
        <path d={CLOSED} />
      </svg>
    </button>
  );
}

/** For all covers at once. The planet has its own beside the die. */
export function SpoilerEye({ isAll, onPress }: { isAll: boolean; onPress: () => void }) {
  const says = isAll ? say.hideSpoilers : say.showSpoilers;
  return (
    <button type="button" className="list-eye" aria-label={says} title={says} aria-pressed={isAll} onClick={onPress} data-stop="">
      <svg viewBox="0 0 48 24" aria-hidden="true">
        <path d={isAll ? OPEN : CLOSED} />
      </svg>
    </button>
  );
}
