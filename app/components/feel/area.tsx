import type { CSSProperties } from "react";
import { AREA, type Area } from "../../feel/areas.ts";

/** The sign of an area, in the color of the words around it. */
export function Sign({ area }: { area: Area }) {
  return (
    <svg className="icon sign" viewBox="0 0 24 24" aria-hidden="true">
      <path d={AREA[area].sign} />
    </svg>
  );
}

/** Makes the color of an area known to the styles below. */
export const colorOf = (area: Area | null) => ({ "--area": area ? AREA[area].color : "var(--ink)" }) as CSSProperties;
