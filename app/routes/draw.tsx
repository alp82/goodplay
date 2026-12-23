import { type CSSProperties, useEffect, useRef, useState } from "react";
import { data, Link, redirect, useNavigate } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { readSide, withSide } from "../../core/catalog/query.ts";
import { coverAddress } from "../components/cover";
import { isTouched, watchTouch } from "../components/feel/flow";
import { PlayCard } from "../components/feel/play-card";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { PageHead } from "../components/page-head";
import { useSide } from "../components/side";
import { sql } from "../database.server";
import { canDraw, drawCards, readTable } from "../feel/draw.server.ts";
import { type Drawn, drawPath, type Pile, PILE_NAMES, PILES, readDrawn, readTurns } from "../feel/piles.ts";
import { EMPTY_MIX, mixPath } from "../feel/query.ts";
import type { Route } from "./+types/draw";
import "../draw.css";

export async function loader({ url }: Route.LoaderArgs) {
  if (!(await canDraw(sql))) throw data(null, { status: 404 });
  const [drawn, turns] = [readDrawn(url.searchParams), readTurns(url.searchParams)];
  if (turns.length > 0) throw redirect(drawPath(await drawCards(sql, drawn, turns), readSide(url.searchParams)));
  return readTable(sql, drawn);
}

const ASKS = ["Turn over your next game", "Two more", "One more", "Play one of these games"];

/** Three cards, one from each pile, and the games that have all three. For evenings when nobody knows what to play. */
export default function Draw({ loaderData: { table, games } }: Route.ComponentProps) {
  const side = useSide();
  const navigate = useNavigate();
  useEffect(watchTouch, []);
  const up: Drawn = Object.fromEntries(Object.entries(table).map(([pile, { key }]) => [pile, key]));
  const names = PILE_NAMES.map((pile) => up[pile]).join();
  /** The piles that were pressed since these cards lie there. Whoever is faster than the cards gets those of all of them. */
  const pressed = useRef<{ table: typeof table; piles: Pile[] }>({ table, piles: [] });
  const turn = (pile: Pile) => {
    const before = pressed.current.table === table ? pressed.current.piles.filter((other) => other !== pile) : [];
    pressed.current = { table, piles: [...before, pile] };
    void navigate(drawPath(up, side, pressed.current.piles), { replace: true, preventScrollReset: true });
  };
  const [arrived] = useState({ up, names });
  const count = Object.keys(table).length;
  const isFull = count === PILE_NAMES.length;
  return (
    <main id="content" className="draw" data-full={isFull || undefined} data-found={Object.keys(arrived.up).length > 0 || undefined}>
      <PageHead title="Draw your next game" description="Three cards, a feeling, something to do and a place, and the games that have all three." path={count === 0 ? "/draw" : null} />
      <h1 aria-live="polite">{isFull && games.length === 0 ? "No game has all three" : ASKS[count]}</h1>
      <ul className="play-cards">
        {PILE_NAMES.map((pile, index) => (
          <PlayCard key={pile} word={table[pile] ?? null} back={PILES[pile].back} index={index} still={up[pile] !== undefined && up[pile] === arrived.up[pile]} to={drawPath(up, side, [pile])} onTurn={() => turn(pile)} />
        ))}
      </ul>
      {games.length > 0 && (
        <ul className="drawn-games" key={names} data-still={names === arrived.names || undefined}>
          {games.map((game, index) => (
            <li key={game.id} style={{ "--index": index } as CSSProperties}>
              <Link to={withSide(gamePath(game), side)} data-stop="">
                <img src={coverAddress(game.coverImageId)} alt="" width={264} height={352} />
                <span>
                  <Name>{game.name}</Name>
                  {game.releaseYear && " "}
                  {game.releaseYear && <small className="game-year">{game.releaseYear}</small>}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {isFull && (
        <p className="draw-next">
          <Link to={drawPath({}, side)} className="button" replace onClick={() => isTouched() || document.querySelector<HTMLElement>(".play-card a")!.focus()} data-stop="">
            <Icon name="again" />
            New cards
          </Link>
          <Link to={mixPath({ ...EMPTY_MIX, wishes: Object.values(up).map((key) => ({ key, amount: "more" })) }, { side })} className="button quiet" data-stop="">
            All games like this
          </Link>
        </p>
      )}
    </main>
  );
}
