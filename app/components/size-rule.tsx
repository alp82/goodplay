import type { ReactNode } from "react";
import type { GameCard } from "../../core/catalog/search.ts";
import { sizeRuleText } from "../wall/cover-size.ts";
import { Ring } from "./score";

/** What the size of a cover and the halves of a ring mean, above the wall that uses them. */
export function SizeRule({ games, children }: { games: GameCard[]; children?: ReactNode }) {
  const anyScore = games.some((game) => game.critics !== null || game.players !== null);
  return (
    <div className="size-rule">
      <Ring critics={94} players={78} />
      <p>
        {sizeRuleText(games)}
        {anyScore && (
          <>
            {" "}
            In the ring, <b className="critics">critics</b> are on the left and <b className="players">players</b> on the right.
          </>
        )}
        {children && <span className="aside"> {children}</span>}
      </p>
    </div>
  );
}
