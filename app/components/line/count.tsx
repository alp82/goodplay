import type { Left } from "../../../core/catalog/charts.ts";
import * as say from "../../texts/lists.ts";
import { many } from "../found-count";

/** How many games are left, where somebody can say it. `without` is what has to go so that there are any. */
export function Count({ left, without = null }: { left: Left | null; without?: string | null }) {
  if (!left) return null;
  const count = many(left.count, left.isMore);
  return <p className="line-count"><b key={count}>{count}</b> {without ? say.butWithout(without) : say.gamesLeft(left.count, false)}</p>;
}
