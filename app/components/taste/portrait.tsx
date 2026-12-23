import { type CSSProperties, Fragment } from "react";
import type { Portrait, SmallGame, TasteWord } from "../../taste/answers.server.ts";
import { takeOut } from "../../taste/store.ts";
import { tasteName } from "../../taste/words.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";

/** So many covers stand in a row on a tile, and so many rows a tile has at most: fewer when it shares the column with others. */
const IN_A_ROW = 4;
const MOST_ROWS = [3, 2];
/** Below the name of a taste there is room for two more words, and on a phone for a single short one. */
const [MORE_WORDS, SHORT] = [2, 13];

interface PortraitProps {
  portrait: Portrait;
  /** Which kind of game the wall is kept to. */
  kind: number | null;
  onKind: (kind: number | null) => void;
  onRate: () => void;
}

/**
 * What somebody goes for, as a tile of the covers that they loved for each kind
 * of game. Covers say it at a glance, and a few words name it. A press on a
 * tile keeps the wall to that kind, and its words can be taken out one by one.
 */
export function OwnPortrait({ portrait: { kinds, alone }, kind, onKind, onRate }: PortraitProps) {
  const several = kinds.length > 1;
  return (
    <section className="portrait" aria-label="What you love" data-kinds={Math.min(3, kinds.length)}>
      <ul style={{ "--tiles": Math.max(1, kinds.length) } as CSSProperties}>
        {kinds.map(({ words, games, loved }, index) => {
          const isOpen = !several || kind === index;
          return (
            <Fragment key={games[0]?.id ?? index}>
              <li className="taste" data-open={isOpen || undefined} data-away={(kind !== null && kind !== index) || undefined} style={{ "--line": index } as CSSProperties}>
                <Tile words={words} games={games} loved={loved} rows={MOST_ROWS[kinds.length - 1] ?? 1} pressed={several ? kind === index : undefined} onPress={() => onKind(kind === index ? null : index)} />
              </li>
              {isOpen && words.length > 0 && (
                <li className="taste-words" style={{ "--line": index } as CSSProperties}>
                  {several && (
                    <button type="button" className="pill" onClick={() => onKind(null)} data-stop="">
                      Show all
                    </button>
                  )}
                  {words.map((word) => (
                    <TraitWord key={word.key} word={word} />
                  ))}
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
              Rate more <span className="long">games</span>
            </span>
          </button>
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
  const [first, ...others] = words;
  const more = others.slice(0, MORE_WORDS);
  const short = others.find(({ text }) => text.length <= SHORT) ?? others[0];
  const inside = (
    <>
      <span className="taste-covers" style={{ "--rows": full } as CSSProperties}>
        {covers.map(({ id, coverImageId }) => (
          <img key={id} src={coverAddress(coverImageId!)} alt="" />
        ))}
        <span className="taste-loved">
          <Icon name="heart" />
          {loved.toLocaleString("en")}
        </span>
      </span>
      {first && (
        <span className="taste-name">
          <b>{tasteName(first.text)}</b>
          {(more.includes(short!) || !short ? more : [...more.slice(0, -1), short]).map((word) => (
            <small key={word.key} data-short={word === short || undefined}>
              {word.text}
            </small>
          ))}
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

/** A word that is true of them, or isn't: then the cross takes it out. */
export function TraitWord({ word }: { word: TasteWord }) {
  return (
    <button type="button" className="trait" onClick={() => takeOut(word)} aria-label={`Take out: ${word.text}`} data-stop="">
      {word.text}
      <Icon name="close" />
    </button>
  );
}
