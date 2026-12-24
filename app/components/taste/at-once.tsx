import { type CSSProperties, type RefObject, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../../core/catalog/names.ts";
import { withSide } from "../../../core/catalog/query.ts";
import type { GameCard } from "../../../core/catalog/search.ts";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import type { Step } from "../../taste/list.ts";
import { undo, useTaste } from "../../taste/store.ts";
import type { Table } from "../../taste/table.ts";
import { SAYS } from "../../taste/words.ts";
import { isLong } from "../../wall/caption.ts";
import { isLastOpened, markOpened } from "../../wall/opening.ts";
import { Cover, coverArt, SmallCover } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { Pixels } from "../pixels";
import { useSide } from "../side";
import { SayCorner } from "./say";
import "../../at-once.css";

/** The covers of the next few games are loaded before they are dealt. */
const WAITING = 3;

interface AtOnceProps {
  list: RefObject<HTMLUListElement | null>;
  /** The loved games, the last one at the end. */
  loved: number[];
  covers: ReadonlyMap<number, string | null>;
  row: Table;
  seats: number;
  /** Something that waited for a hand to leave the row can happen now. */
  onFree: () => void;
  onward: string;
  onDone: () => void;
}

/** What comes out of the answers, right above the covers that ask: the loved games, the games that fit them, and the way on. */
export function AtOnce({ list, loved, covers, row, seats, onFree, onward, onDone }: AtOnceProps) {
  const isReady = loved.length >= ENOUGH_LOVED;
  /** Whoever comes back finds these dealt already. */
  const [wereThere] = useState(() => new Set(row.places.map((game) => game?.id)));
  const waiting = row.deck.filter(({ id }) => !row.places.some((game) => game?.id === id)).slice(0, WAITING);
  return (
    <div className="at-once" data-ready={isReady || undefined}>
      <Slots loved={loved} covers={covers} />
      <ul ref={list} className="dealt" aria-label="Games for you" data-first={(row.taken.length === 0 && row.back === null) || undefined} onPointerLeave={(event) => event.pointerType === "mouse" && onFree()}>
        {Array.from({ length: seats }, (_, at) => {
          const game = row.places[at];
          return game ? <Dealt key={game.id} game={game} at={at} wasThere={wereThere.has(game.id)} /> : <li key={`free ${at}`} className="free" style={{ "--at": at } as CSSProperties} aria-hidden="true" />;
        })}
        {waiting.map((game) => (
          <Dealt key={game.id} game={game} at={0} waits />
        ))}
      </ul>
      <div className="way-on">
        <button type="button" className="button" disabled={!isReady} onClick={onDone} data-stop="">
          {onward}
          <Icon name="next" />
        </button>
        <TakeBack covers={covers} />
      </div>
    </div>
  );
}

/** Three places for games that somebody loved. Once all are taken they lie on each other, and make room. */
function Slots({ loved, covers }: Pick<AtOnceProps, "loved" | "covers">) {
  const { step } = useTaste();
  const shown = loved.slice(-ENOUGH_LOVED);
  /** It is flying here right now. */
  const coming = step?.verdict === "loved" && step.game === shown.at(-1) ? step : null;
  return (
    <div className="slots" style={{ "--last": shown.length - 1 } as CSSProperties}>
      <output className="visually-hidden">{`${shown.length} of ${ENOUGH_LOVED} games you loved`}</output>
      {Array.from({ length: ENOUGH_LOVED }, (_, at) => {
        const id = shown[at];
        const cover = id === undefined ? null : covers.get(id);
        return (
          <span key={id ?? `free ${at}`} className="slot" style={{ "--at": at } as CSSProperties} data-next={at === shown.length || undefined} data-comes={(coming && id === coming.game) || undefined}>
            {id === undefined ? <Icon name="heart" /> : cover && <SmallCover imageId={cover} />}
          </span>
        );
      })}
      <i className="landing" />
      {coming && <Pixels key={coming.number} effect="love" />}
    </div>
  );
}

/** A game that fits somebody. It leads to its page and is answered like any other cover. */
function Dealt({ game, at, waits = false, wasThere = false }: { game: GameCard; at: number; waits?: boolean; wasThere?: boolean }) {
  const side = useSide();
  return (
    <li className={waits ? "waits" : "brick"} data-game={waits ? undefined : game.id} data-size={1} data-was-there={wasThere || undefined} inert={waits} style={{ ...coverArt(game.coverImageId), "--at": at } as CSSProperties}>
      <Link to={withSide(gamePath(game), side)} viewTransition className="tile" data-opened={isLastOpened("dealt", game.id) || undefined} onClick={(event) => markOpened(event.currentTarget, "dealt", game.id)}>
        <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 29vw, (max-width: 1099px) 16vw, 180px" first />
        <span className="caption">
          <span className="caption-words">
            <span className="game-name" data-long={isLong(game.name) || undefined} title={game.name}>
              <Name>{game.name}</Name>
            </span>
          </span>
        </span>
      </Link>
      <SayCorner game={game} />
    </li>
  );
}

/** Takes the last answer back, and shows which one that is. */
function TakeBack({ covers }: Pick<AtOnceProps, "covers">) {
  const { step, canUndo } = useTaste();
  const [last, setLast] = useState<Step | null>(step);
  if (step && step !== last) setLast(step);
  const { number, game, verdict, about } = last ?? {};
  const cover = game ? covers.get(game) : null;
  return (
    <button type="button" className="take-back" onClick={undo} disabled={!canUndo} aria-label={verdict && about ? `Undo: ${SAYS[verdict].text}, ${about}` : "Undo"} data-stop="">
      {verdict && (
        <span className="last" key={number} data-verdict={verdict}>
          {cover && <SmallCover imageId={cover} />}
          <span className="say-badge">
            <Icon name={SAYS[verdict].icon} />
          </span>
        </span>
      )}
      <Icon name="undo" />
    </button>
  );
}
