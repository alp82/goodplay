import type { GameCard } from "../../core/catalog/search.ts";
import { sizeRuleText } from "../wall/cover-size.ts";
import { SideSwitch, useSide } from "./side";

/** Whose scores make the covers big, and what a size and the halves of a ring mean. It hangs above every wall. */
export function SizeRule({ games }: { games: GameCard[] }) {
  const side = useSide();
  const anyScore = games.some((game) => game.critics !== null || game.players !== null);
  return (
    <div className="size-rule">
      <SideSwitch />
      <p>
        {sizeRuleText(games, side)}
        {anyScore && (
          <>
            {" "}
            In the ring: <b className="critics">critics</b> left, <b className="players">players</b> right.
          </>
        )}
      </p>
    </div>
  );
}
