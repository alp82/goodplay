import { type CSSProperties, type MouseEvent, type RefObject, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../../core/catalog/names.ts";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import type { OwnWord } from "../../feel/own-words.server.ts";
import { EMPTY_MIX, mixPath } from "../../feel/query.ts";
import type { loader } from "../../routes/feel-games";
import { BRICK_SCREENS, rowsOf } from "../../wall/bricks.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";
import { useSide } from "../side";
import { colorOf, Sign } from "./area";
import { useClosing } from "./closing.ts";
import { staysHere } from "./press.ts";
import { useAnswer } from "./use-answer.ts";

interface OwnFeelProps {
  game: { id: number };
  words: OwnWord[];
  /** What somebody goes for, and what puts them off, by its address. */
  yours?: string[];
  off?: string[];
}

/**
 * What makes a game what it is, right below its name, to be read in three
 * seconds: a few words as bricks, the most telling one the biggest. A press on
 * one shows other games that have a lot of it.
 */
export function OwnFeel({ game, words, yours = [], off = [] }: OwnFeelProps) {
  const side = useSide();
  const [open, setOpen] = useState<OwnWord | null>(null);
  const section = useClosing(open !== null, () => setOpen(null));
  if (words.length === 0) return null;
  /** Without a script, and in a new tab, a word leads to all games that have a lot of it. */
  const press = (event: MouseEvent, word: OwnWord) => {
    if (!staysHere(event)) return;
    event.preventDefault();
    setOpen(open?.key === word.key ? null : word);
  };
  return (
    <section ref={section as RefObject<HTMLElement>} className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="visually-hidden">
        What it feels like
      </h2>
      {BRICK_SCREENS.map((screen) => (
        <div key={screen} className="bricks" data-screen={screen}>
          {rowsOf(words, screen).map((row) => (
            <ul key={row[0]!.key}>
              {row.map((word) => (
                <li key={word.key} data-first={word === words[0] || undefined} style={colorOf(word.area)}>
                  <Link to={allWith(word, side)} aria-expanded={open?.key === word.key} onClick={(event) => press(event, word)} data-stop="">
                    {word.area && <Sign area={word.area} />}
                    <span>{word.text}</span>
                    {off.includes(word.key) ? <Mark kind="off" /> : yours.includes(word.key) && <Mark kind="yours" />}
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>
      ))}
      {open && <Shared key={open.key} word={open} without={game.id} side={side} />}
    </section>
  );
}

const allWith = ({ key }: OwnWord, side: Side) => mixPath({ ...EMPTY_MIX, wishes: [{ key, amount: "lots" }] }, { side });

/** The badge that a cover gets for the same: a heart, or a cross. */
function Mark({ kind }: { kind: "yours" | "off" }) {
  return (
    <span className="brick-mark" data-kind={kind}>
      <Icon name={kind === "off" ? "close" : "heart"} />
      <span className="visually-hidden">{kind === "off" ? " (puts you off)" : " (you go for it)"}</span>
    </span>
  );
}

const PLACES = [0, 1, 2, 3, 4];

/** The best known games that have a lot of the same, right below the words. */
function Shared({ word, without, side }: { word: OwnWord; without: number; side: Side }) {
  const answer = useAnswer<Awaited<ReturnType<typeof loader>>>(`/feel/games?${new URLSearchParams({ key: word.key, without: String(without) })}`);
  const games = answer === null ? [] : answer?.games;
  return (
    <div className="shared" style={colorOf(word.area)} data-closes="">
      <p>
        {word.area && <Sign area={word.area} />}
        <b>{word.text}</b>
        <Link to={allWith(word, side)} aria-label={`All games with a lot of ${word.text}`} data-stop="">
          More
          <Icon name="next" />
        </Link>
      </p>
      <ul aria-busy={!games}>
        {/* Before the games are there, their places are. */}
        {PLACES.slice(0, games?.length).map((place) => {
          const game = games?.[place];
          return (
            <li key={place} style={{ "--index": place } as CSSProperties}>
              {game && (
                <Link to={withSide(gamePath(game), side)} title={game.name} data-stop="">
                  <img src={coverAddress(game.coverImageId)} alt={game.name} width={132} height={176} />
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
