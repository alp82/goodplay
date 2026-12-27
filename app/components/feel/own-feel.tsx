import { type CSSProperties, type MouseEvent, type RefObject, useState } from "react";
import { Link } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { GameLink } from "../../back/game-link";
import { AREA } from "../../feel/areas.ts";
import type { FeltWord, OwnArea } from "../../feel/own-areas.server.ts";
import { EMPTY_MIX, mixPath } from "../../feel/query.ts";
import type { loader } from "../../routes/feel-games";
import { wordPath } from "../../word-planet/groups.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { useSide } from "../side";
import { colorOf, Sign } from "./area";
import { useClosing } from "./closing.ts";
import { staysHere } from "./press.ts";
import { useAnswer } from "./use-answer.ts";
import * as say from "../../texts/fits.ts";

interface OwnFeelProps {
  game: { id: number };
  areas: OwnArea[];
  /** What somebody goes for, and what puts them off, by its address. */
  yours?: string[];
  off?: string[];
}

/**
 * What makes a game what it is, right below its name, to be read in three
 * seconds: its strongest areas beside each other, each with a few words. A
 * press on a word shows other games that have a lot of it.
 */
export function OwnFeel({ game, areas, yours = [], off = [] }: OwnFeelProps) {
  const side = useSide();
  const [open, setOpen] = useState<FeltWord | null>(null);
  const section = useClosing(open !== null, () => setOpen(null));
  if (areas.length === 0) return null;
  /** Without a script, and in a new tab, a word leads to its place on the planet, with all games that have a lot of it. */
  const press = (event: MouseEvent, word: FeltWord) => {
    if (!staysHere(event)) return;
    event.preventDefault();
    setOpen(open?.key === word.key ? null : word);
  };
  return (
    <section ref={section as RefObject<HTMLElement>} className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="visually-hidden">
        {say.whatFeel}
      </h2>
      <ul className="own-areas">
        {areas.map(({ area, words }) => (
          <li key={area} style={colorOf(area)}>
            {area && (
              <h3>
                <Sign area={area} />
                {AREA[area].name}
              </h3>
            )}
            <ul>
              {words.map((word, index) => (
                <li key={word.key} data-long={word.text.length > (index === 0 ? FIRST_LINE : LINE) || undefined}>
                  <Link to={allWith(word, side)} aria-expanded={open?.key === word.key} onClick={(event) => press(event, word)} data-stop="">
                    <span>{word.text}</span>
                    {off.includes(word.key) ? <Mark kind="off" /> : yours.includes(word.key) && <Mark kind="yours" />}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
      {open && <Shared key={open.key} word={open} without={game.id} side={side} />}
    </section>
  );
}

/** So many letters stand on one line of a column on a phone: of the first word, which is bigger, and of the others. */
const [FIRST_LINE, LINE] = [18, 22];

/** To its place on the planet of words. One that isn't there leads to the search for it. */
const allWith = ({ key, slug }: FeltWord, side: Side) => (slug ? withSide(wordPath([slug]), side) : mixPath({ ...EMPTY_MIX, wishes: [{ key, amount: "lots" }] }, { side }));

/** The badge that a cover gets for the same: a heart, or a cross. */
function Mark({ kind }: { kind: "yours" | "off" }) {
  return (
    <span className="own-mark" data-kind={kind}>
      <Icon name={kind === "off" ? "close" : "heart"} />
      <span className="visually-hidden">{kind === "off" ? say.putsOff : say.goesFor}</span>
    </span>
  );
}

const PLACES = [0, 1, 2, 3, 4];

/** The best known games that have a lot of the same, right below the words. */
function Shared({ word, without, side }: { word: FeltWord; without: number; side: Side }) {
  const { answer } = useAnswer<Awaited<ReturnType<typeof loader>>>(`/feel/games?${new URLSearchParams({ key: word.key, without: String(without) })}`);
  const games = answer === null ? [] : answer?.games;
  return (
    <div className="shared" style={colorOf(word.area)} data-closes="">
      <p>
        {word.area && <Sign area={word.area} />}
        <b>{word.text}</b>
        <Link to={allWith(word, side)} aria-label={say.lotsOf(word.text)} data-stop="">
          {say.more}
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
                <GameLink game={game} list="shared" title={game.name} data-stop="">
                  <SmallCover className="cover" imageId={game.coverImageId} alt={game.name} width={132} height={176} />
                </GameLink>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
