import { type RefObject, useState } from "react";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { useTaste } from "../../taste/store.ts";
import type { Table } from "../../taste/table.ts";
import { Cover } from "../cover";
import { Icon, Mark } from "../icons";
import { Brick } from "./brick";
import * as say from "../../texts/frame.tsx";

/** The covers of the next few games are loaded before they are dealt. */
const WAITING = 3;

/** The first one is large everywhere, and the second one on a computer. */
const LARGE = ["(max-width: 760px) 63vw, 360px", "(max-width: 760px) 31vw, 360px"];

interface IdeasProps {
  list: RefObject<HTMLUListElement | null>;
  row: Table;
  seats: number;
  /** How many games they have loved. */
  loved: number;
  confirmed: boolean;
  /** Something that waited for a hand to leave them can happen now. */
  onFree: () => void;
  onward: string;
  onDone: () => void;
}

/** The games that fit somebody, below everything that they come from. Until three loved games are said, their cards lie face down in the dark. */
export function Ideas({ list, row: { places, deck }, seats, loved, confirmed, onFree, onward, onDone }: IdeasProps) {
  const there = places.flatMap((game) => (game ? [game.id] : []));
  const isReady = loved >= ENOUGH_LOVED;
  const { step } = useTaste();
  /** Whoever comes back finds these dealt already. */
  const [wereThere] = useState(there);
  const waiting = deck.filter(({ id }) => !there.includes(id)).slice(0, WAITING);
  return (
    <section className="ideas" data-ready={isReady || undefined}>
      <header>
        <Mark />
        <h2>{say.gamesForYou}</h2>
        <button type="button" className="onward" disabled={!isReady || !confirmed} onClick={onDone} data-stop="">
          {onward}
          <Icon name="next" />
        </button>
      </header>
      <ul ref={list} className="dealt" aria-label={say.gamesForYou} onPointerLeave={(event) => event.pointerType === "mouse" && onFree()}>
        {Array.from({ length: seats }, (_, at) => {
          const game = places[at];
          return game ? <Brick key={game.id} game={game} pile="dealt" sizes={LARGE[at]} at={at} came={wereThere.includes(game.id) ? "already" : loved === ENOUGH_LOVED && step?.verdict === "loved" ? "first" : "later"} /> : <li key={`free ${at}`} className="back" aria-hidden="true" />;
        })}
        {waiting.map((game) => (
          <li key={game.id} className="waits" inert>
            <Cover imageId={game.coverImageId} name={game.name} sizes="180px" first />
          </li>
        ))}
      </ul>
    </section>
  );
}
