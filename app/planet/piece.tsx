import { type CSSProperties, type RefObject, useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import type { GameCard } from "../../core/catalog/search.ts";
import { planetFile } from "../../core/planet/address.ts";
import type { Around } from "../../core/planet/sheets.ts";
import { SmallCover } from "../components/cover";
import { HOME, isWhole } from "../back/from.ts";
import { useWayBack } from "../back/way";
import { fliesFrom } from "../wall/opening.ts";
import { bring } from "./bring.ts";
import { CanFly } from "./can-fly";
import { Sign } from "./sign";
import "../planet-piece.css";
import { allGames } from "../texts/frame.tsx";

/** So many pixels before it is in sight its covers are asked for. Who never scrolls down to it needs none of them. */
const SOON = "250px";

/** The part of the planet where this game hangs, and the way there. On a phone it stands right below the score, so a page has it twice and shows one. */
export function Piece({ game, region, on }: { game: Pick<GameCard, "id" | "coverImageId">; region: { name: string | null }; on: "desk" | "phone" }) {
  const piece = useRef<HTMLAnchorElement>(null);
  const own = useRef<HTMLSpanElement>(null);
  const { from, goes, away } = useWayBack(game, region);
  const around = useAround(piece, `/planet/around/${game.id}${on === "phone" ? "?phone" : ""}`);
  return (
    <>
      {on === "phone" && <CanFly />}
      <Link
        ref={piece}
        className="piece"
        data-on={on}
        data-later=""
        to={away}
        state={HOME}
        onClick={(event) => {
          fliesFrom(own.current);
          // Whoever has come from there finds it as they left it.
          if (isWhole(from)) goes(event);
        }}
      >
        <span className="piece-window" aria-hidden="true">
          {around && <Ball around={around} />}
          <span ref={own} className="piece-own">
            {game.coverImageId && <SmallCover className="cover" imageId={game.coverImageId} loading="lazy" />}
          </span>
        </span>
        <strong>{region.name ?? allGames}</strong>
        <span className="piece-sign">
          <Sign name="planet" />
        </span>
      </Link>
    </>
  );
}

/** Radius of the piece, in heights of a small cover. The planet itself is three times as large, and so close it would look flat. */
const RADIUS = 13.5;

function Ball({ around: { sheets, covers } }: { around: Around }) {
  return (
    <span className="piece-ball" style={{ "--radius": RADIUS } as CSSProperties}>
      {covers.map(({ sheet, column, row, isLarge, up, right }) => {
        const size = isLarge ? 2 : 1;
        const away = Math.hypot(right / 9, up / 4.6);
        return (
          <i
            key={`${up} ${right}`}
            style={{
              "--size": size,
              opacity: Math.max(0.12, 0.96 - away * 0.78).toFixed(2),
              animationDelay: `${Math.round(away * 420)}ms`,
              transform: `rotateY(${(right / RADIUS).toFixed(4)}rad) rotateX(${(up / RADIUS).toFixed(4)}rad) translateZ(calc(var(--radius) * var(--high)))`,
              ...(sheet !== null && pictureFrom(sheets[sheet]!, column, row, size)),
            } as CSSProperties}
          />
        );
      })}
    </span>
  );
}

function pictureFrom({ file, columns, rows }: Around["sheets"][number], column: number, row: number, size: number): CSSProperties {
  const share = (at: number, of: number) => (of > size ? `${((at / (of - size)) * 100).toFixed(3)}%` : "0");
  return {
    backgroundImage: `url(${planetFile(file)})`,
    backgroundSize: `${(columns / size) * 100}% ${(rows / size) * 100}%`,
    backgroundPosition: `${share(column, columns)} ${share(row, rows)}`,
  };
}

/** What hangs around the game, once somebody comes near and all of it can be drawn at once. */
function useAround(piece: RefObject<HTMLElement | null>, address: string): Around | null {
  const [around, setAround] = useState<Around | null>(null);
  useEffect(() => {
    const gone = new AbortController();
    const show = async () => {
      const next = (await (await bring(address, { signal: gone.signal })).json()) as Around | null;
      await Promise.all(next?.sheets.map(({ file }) => {
        const image = new Image();
        image.src = planetFile(file);
        return image.decode();
      }) ?? []);
      if (!gone.signal.aborted) setAround(next);
    };
    const near = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      near.disconnect();
      // Without its neighbours the cover and the name still show the way.
      show().catch(() => {});
    }, { rootMargin: SOON });
    // Out of sight it doesn't sway.
    const sight = new IntersectionObserver(([entry]) => entry?.target.toggleAttribute("data-seen", entry.isIntersecting));
    for (const eye of [near, sight]) if (piece.current) eye.observe(piece.current);
    return () => {
      for (const eye of [near, sight]) eye.disconnect();
      gone.abort();
    };
  }, [piece, address]);
  return around;
}
