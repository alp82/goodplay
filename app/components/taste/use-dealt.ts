import { type Dispatch, type RefObject, type SetStateAction, useEffectEvent, useLayoutEffect } from "react";
import type { GameCard } from "../../../core/catalog/search.ts";
import { heldNow } from "../../corners/held.ts";
import { dealBest, EMPTY_TABLE, isSame, settle, type Table } from "../../taste/table.ts";

interface Dealing {
  list: RefObject<HTMLUListElement | null>;
  /** The games that fit them, by the last thing that they said. Undefined while the answer to that is on its way. */
  best: GameCard[] | undefined;
  isReady: boolean;
  known: ReadonlySet<number>;
  seats: number;
  /** What lies elsewhere on the page. */
  elsewhere: ReadonlySet<number>;
}

/**
 * Keeps the row of games for somebody up to date. What they answer leaves at
 * once, and the best ones come as soon as they are known, but never under
 * their hand. The function deals what had to wait for that.
 */
export function useDealt([row, setRow]: [Table, Dispatch<SetStateAction<Table>>], { list, best, isReady, known, seats, elsewhere }: Dealing): () => void {
  const settled = isReady ? settle(row, known, seats, elsewhere) : EMPTY_TABLE;
  if (!isSame(row, settled)) setRow(settled);
  const deal = () => {
    if (!best) return;
    const underHand = [...list.current!.querySelectorAll<HTMLElement>(".brick:is(:hover, :active, :focus-within)")].map((brick) => Number(brick.dataset.game));
    // A finger has opened its signs, or the keyboard is on it.
    const held = heldNow()?.game.id ?? 0;
    setRow((before) => dealBest(before, best, { known, seats, elsewhere, held: new Set([...underHand, held]) }));
  };
  const dealNow = useEffectEvent(deal);
  useLayoutEffect(() => {
    if (best) dealNow();
  }, [best]);
  return deal;
}
