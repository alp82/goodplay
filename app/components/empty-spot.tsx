import type { ReactNode } from "react";
import { Pixels } from "./pixels";

/** Where a cover would hang and none does. Somebody lives there. */
export function EmptySpot({ children }: { children: ReactNode }) {
  return (
    <div className="empty-spot">
      <span className="empty-frame">
        <Pixels effect="ghost" />
      </span>
      <div>{children}</div>
    </div>
  );
}
