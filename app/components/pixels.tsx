import type { CoverSize } from "../wall/cover-size.ts";

/**
 * The only pixels on the site: short effects at a moment that matters. They
 * are pictures that CSS plays, so nothing waits for them, and they stay still
 * or away when someone asks for less motion. A better score sparks more.
 */
export function Pixels({ effect, strength }: { effect: "burst" | "ghost" | "impact" | "love"; strength?: CoverSize }) {
  return (
    <span className={`pixels pixels-${effect}`} data-strength={strength} aria-hidden="true">
      <i />
    </span>
  );
}
