import { type CSSProperties, Fragment, type ReactNode, useState } from "react";
import { Link } from "react-router";
import type { Portrait, SmallGame, TasteWord } from "../../taste/answers.server.ts";
import { useTaste } from "../../taste/store.ts";
import { turnWord } from "../../taste/turn-word.ts";
import { tasteName, YOU_LOVED } from "../../taste/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import * as say from "../../texts/taste.tsx";
import { inDigits } from "../../../core/language.ts";

/** So many covers stand in a row on a tile, and so many rows a tile has at most: fewer when it shares the column with others. */
const IN_A_ROW = 4;
const MOST_ROWS = [3, 2];
/** Below the name of a taste there is room for two more words, and on a phone for a single short one. */
const [MORE_WORDS, SHORT] = [2, 13];

interface LovedOnesProps {
  loved: number;
  /** Where all of them are. */
  to: string;
}

/** The name that the shelf has at the start, with the same sign. It leads to all the games that somebody loved. */
export function LovedOnes({ loved, to }: LovedOnesProps) {
  return (
    <h2 className="you-loved">
      <Link to={to} preventScrollReset data-stop="">
        <Icon name="heart" />
        {YOU_LOVED} <small>{inDigits(loved)}</small>
        <Icon name="next" />
      </Link>
    </h2>
  );
}

interface PortraitProps {
  bring: ReactNode;
  portrait: Portrait;
  /** Which kind of game the wall is kept to. */
  kind: number | null;
  onKind: (kind: number | null) => void;
  onRate: () => void;
  /** Its name. */
  children: ReactNode;
}

/**
 * What somebody goes for, as a tile of the covers that they loved for each kind
 * of game. Covers say it at a glance, and a few words name it. A press on a
 * tile keeps the wall to that kind and shows its words.
 */
export function OwnPortrait({ bring, portrait: { kinds, alone }, kind, onKind, onRate, children }: PortraitProps) {
  const several = kinds.length > 1;
  return (
    <section className="portrait" aria-label={say.whatYouLove} data-kinds={Math.min(3, kinds.length)}>
      {children}
      <ul style={{ "--tiles": Math.max(1, kinds.length) } as CSSProperties}>
        {kinds.map((one, index) => {
          const isOpen = !several || kind === index;
          return (
            <Fragment key={one.games[0]?.id ?? index}>
              <li className="taste" data-open={isOpen || undefined} data-away={(kind !== null && kind !== index) || undefined}>
                <Tile {...one} rows={MOST_ROWS[kinds.length - 1] ?? 1} pressed={several ? kind === index : undefined} onPress={() => onKind(kind === index ? null : index)} />
              </li>
              {isOpen && one.words.length > 0 && (
                <li className="taste-words">
                  {several && (
                    <button type="button" className="pill" onClick={() => onKind(null)} data-stop="">
                      {say.showAll}
                    </button>
                  )}
                  <Words words={one.words} of="loved" />
                </li>
              )}
            </Fragment>
          );
        })}
        {kinds.length === 0 && alone.length > 0 && (
          <li className="taste" data-open="">
            <Tile words={[]} games={alone} loved={alone.length} rows={MOST_ROWS[0]!} />
          </li>
        )}
        <li className="taste-add">
          <button type="button" className="pill" onClick={onRate} data-stop="">
            <Icon name="plus" />
            <span>
              {say.rateMoreShort((text) => <span className="long">{text}</span>)}
            </span>
          </button>
          {bring}
        </li>
      </ul>
    </section>
  );
}

interface TileProps {
  words: TasteWord[];
  games: SmallGame[];
  loved: number;
  rows: number;
  /** Undefined where there is nothing to choose, because there is only one. */
  pressed?: boolean | undefined;
  onPress?: () => void;
}

function Tile({ words, games, loved, rows, pressed, onPress }: TileProps) {
  const covers = games.filter(({ coverImageId }) => coverImageId).slice(0, IN_A_ROW * 3);
  // Only whole rows, so that no gap looks like a missing game.
  const full = Math.max(1, Math.min(rows, Math.floor(covers.length / IN_A_ROW)));
  const [first, ...others] = words.filter(({ out }) => !out);
  const more = others.slice(0, MORE_WORDS);
  const short = others.find(({ text }) => text.length <= SHORT) ?? others[0];
  if (short && !more.includes(short)) more.splice(-1, 1, short);
  const inside = (
    <>
      <span className="taste-covers" style={{ "--rows": full } as CSSProperties}>
        {covers.map(({ id, coverImageId }) => (
          <SmallCover key={id} imageId={coverImageId!} />
        ))}
      </span>
      {(first || pressed !== undefined) && (
        <span className="taste-name">
          <span>
            <b>
              <Icon name="heart" />
              {first ? tasteName(first.text) : loved}
            </b>
            {more.map((word) => (
              <small key={word.key} data-short={word === short || undefined}>
                {word.text}
              </small>
            ))}
          </span>
          {pressed !== undefined && <Icon name="down" />}
        </span>
      )}
    </>
  );
  if (pressed === undefined) return <div className="taste-tile">{inside}</div>;
  return (
    <button type="button" className="taste-tile" aria-pressed={pressed} onClick={onPress} data-stop="">
      {inside}
    </button>
  );
}

/**
 * Words with the badge that a cover gets for the same: a heart for what
 * somebody loves, and a cross for what isn't for them. A press takes it back,
 * as it does for a game. A word keeps its place then, and with it the focus.
 */
export function Words({ words, of }: { words: TasteWord[]; of: "loved" | "no" }) {
  const { form } = useTaste();
  const [order, setOrder] = useState<string[]>([]);
  const keys = words.map(({ key }) => key);
  const next = [...order.filter((key) => keys.includes(key)), ...keys.filter((key) => !order.includes(key))];
  if (next.join() !== order.join()) setOrder(next);
  return next.map((key) => {
    const word = words.find((one) => one.key === key)!;
    const counts = form.traits[key] !== "either";
    return (
      <button key={key} type="button" className="trait" data-verdict={counts ? of : undefined} aria-pressed={counts} onClick={() => turnWord(word)} data-stop="">
        <span className="say-badge">
          <Icon name={of === "loved" ? "heart" : "close"} />
        </span>
        {word.text}
      </button>
    );
  });
}
