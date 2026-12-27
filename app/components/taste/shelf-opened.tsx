import { useLayoutEffect, useRef } from "react";
import { EMPTY_FORM } from "../../../core/taste/verdicts.ts";
import { useAnswer } from "../../taste/ask.ts";
import { useTaste } from "../../taste/store.ts";
import { EMPTY_TABLE } from "../../taste/table.ts";
import { Brick } from "./brick";
import { Failed } from "./failed";
import { comeFrom } from "./flight.ts";
import { useSeatKeys } from "./seat-keys.ts";
import * as say from "../../texts/taste.tsx";

interface OpenedProps {
  /** What lay there when it was opened, and what somebody loves now. */
  were: number[];
  loved: number[];
  covers: ReadonlyMap<number, string | null>;
}

/**
 * All of them. A game that somebody takes off keeps its place until the shelf
 * is closed, so nothing moves under their hand and a second press brings it back.
 */
export function Opened({ were, loved, covers }: OpenedProps) {
  const { verdicts } = useTaste();
  const list = useRef<HTMLUListElement>(null);
  const games = [...were, ...loved.filter((id) => !were.includes(id))];
  const answer = useAnswer("cards", EMPTY_FORM, { games: games.toSorted((a, b) => a - b) });
  const cards = new Map(answer.data?.map((card) => [card.id, card]));
  useLayoutEffect(() => {
    // Each grows from its small cover on the shelf, which is out of sight now.
    for (const slot of document.querySelectorAll<HTMLElement>(".slot[data-stands]")) {
      const tile = list.current!.querySelector<HTMLElement>(`[data-game="${slot.dataset.stands}"] .tile`);
      if (tile) comeFrom(tile, slot);
    }
  }, []);
  useSeatKeys(list, EMPTY_TABLE);
  return (
    <>
      <ul ref={list} className="opened" aria-label={say.gamesLoved}>
        {games.map((id) => {
          const coverImageId = covers.get(id);
          // Its cover is known before its name is. A game that has left the catalog has neither.
          const game = cards.get(id) ?? (coverImageId && { id, coverImageId, name: "", slug: "" });
          if (!game) return answer.waiting && <li key={id} className="seat" />;
          return <Brick key={id} game={game} pile="shelf" data-off={verdicts.get(id) !== "loved" || undefined} />;
        })}
      </ul>
      <Failed answer={answer}>{say.theNames}</Failed>
    </>
  );
}
