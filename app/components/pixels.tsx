/**
 * The only pixels on the site: short effects at a moment that matters. They
 * are pictures that CSS plays, so nothing waits for them, and they stay still
 * or away when someone asks for less motion.
 */
export function Pixels({ effect }: { effect: "burst" | "ghost" }) {
  return (
    <span className={`pixels pixels-${effect}`} aria-hidden="true">
      <i />
    </span>
  );
}
