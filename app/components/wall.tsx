import { Component, type CSSProperties, type ReactNode, type RefObject, useEffect, useRef } from "react";
import { Link, useNavigationType } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { type Side, withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { type CoverSize, coverSize } from "../wall/cover-size.ts";
import { captionStrip, heldTogether, isLong, REACH } from "../wall/caption.ts";
import { layoutLike, layoutWall, type Screen } from "../wall/layout.ts";
import { moveByKey } from "../wall/navigate.ts";
import { isLastOpened, markOpened } from "../wall/opening.ts";
import { type HungBefore, hungBefore, regrow } from "../wall/regrow.ts";
import { Cover, coverArt } from "./cover";
import { Name } from "./name";
import { Score, Sides } from "./score";
import { useSide } from "./side";
import { Corners } from "../corners/corners";

const SCREENS: Screen[] = ["desk", "tablet", "phone"];
/** Roughly what the first screen of a computer holds. */
const FIRST_SCREEN = 10;
/** On a computer, a wall with something beside it is narrower. With more columns its small covers would be smaller than on a phone. */
export const BESIDE = { columns: 8 };
/** As narrow as such a wall gets. */
const NARROWEST_BESIDE = 1000;

interface WallProps<Game extends GameCard> {
  games: Game[];
  /** Tells the lists of a page apart. */
  name?: string;
  /** Something to say about each game, such as why it is here. */
  note?: (game: Game) => string | null | undefined;
  /** How many lines a note may take before it is cut. */
  noteLines?: number;
  /** Someone asked for this order. Otherwise a game may move for a better fit. */
  inOrder?: boolean;
  /** The wall is the first thing on the page. */
  first?: boolean;
  /** The games that hang here for both sides, where a page chooses others for one side. */
  forBoth?: Game[];
  /** What the games were chosen by. When it changes, the covers that stay move to their new places. */
  chosenBy?: string;
  /** For a list where all covers are as big. Wherever sizes differ, they stand for the score. */
  sizeOf?: (game: Game) => CoverSize;
  /** On a computer something stands beside this wall. */
  beside?: boolean;
  /** Something that sets a game apart from the others here, as a sign on its cover. */
  sign?: (game: Game) => ReactNode;
  /** Something lies over its cover, because that would give a story away. Then nothing can be said about it. */
  isShut?: ((game: Game) => boolean) | undefined;
  /** What stands below the note. Only the biggest covers have room for it. */
  more?: (game: Game) => ReactNode;
}

/** Games as covers on a wall. The better the score of the chosen side, the bigger the cover. */
export function Wall<Game extends GameCard>(props: WallProps<Game>) {
  const { games, name = "wall", note, noteLines = 2, inOrder = false, first = false, forBoth = games, chosenBy = "", sizeOf, beside = false, sign, isShut, more } = props;
  const list = useRef<HTMLUListElement>(null);
  // The arrow keys are a shortcut. Every cover is a link that Tab reaches too.
  useEffect(() => {
    const wall = list.current!;
    const listen = (event: KeyboardEvent) => moveByKey(event, wall);
    wall.addEventListener("keydown", listen);
    return () => wall.removeEventListener("keydown", listen);
  }, []);
  // Whoever comes back goes on at the cover they opened, not at the top of the page.
  const cameBack = useNavigationType() === "POP";
  useEffect(() => {
    if (cameBack && document.activeElement === document.body) {
      list.current!.querySelector<HTMLElement>("[data-opened]")?.focus({ preventScroll: true });
    }
  }, [cameBack]);

  const side = useSide();
  const sizes = games.map((game) => sizeOf?.(game) ?? coverSize(game, side));
  const words = games.map((game, index) => ({ name: heldTogether(game.name), size: sizes[index]!, note: note?.(game) ?? null }));
  const withNotes = words.some((game) => game.note);
  const usual = forBoth.map((game) => sizeOf?.(game) ?? coverSize(game, "both"));
  const layouts = SCREENS.map((screen) => {
    const wishes = { withNotes, inOrder, ...(beside && screen === "desk" && BESIDE) };
    return { screen, layout: side === "both" ? layoutWall(sizes, screen, wishes) : layoutLike(usual, sizes, screen, wishes) };
  });

  const style: Record<string, string | number> = { "--note-lines": noteLines };
  for (const { screen, layout } of layouts) {
    style[`--columns-${screen}`] = layout.columns;
    if (screen === "phone") continue;
    const { height, lines } = captionStrip(words, screen, layout, noteLines, beside && screen === "desk" ? NARROWEST_BESIDE : undefined);
    style[`--lines-${screen}`] = lines;
    style[`--caption-${screen}`] = `${height}px`;
  }
  return (
    <div className="wall" data-beside={beside || undefined}>
      <Hanging list={list} hungFor={`${side} ${chosenBy}`} style={style as CSSProperties}>
        {games.map((game, index) => {
          const places = layouts.map(({ screen, layout }) => ({ screen, columns: layout.columns, ...layout.places[index]! }));
          return (
            <Brick
              key={game.id}
              game={game}
              list={name}
              size={sizes[index]!}
              places={places}
              note={words[index]!.note}
              sign={sign?.(game)}
              hasCorners={!isShut?.(game)}
              more={more?.(game)}
              side={side}
              first={first && index < FIRST_SCREEN}
            />
          );
        })}
      </Hanging>
    </div>
  );
}

interface HangingProps {
  list: RefObject<HTMLUListElement | null>;
  /** The side and the search. A wall for another one hangs anew. */
  hungFor: string;
  style: CSSProperties;
  children: ReactNode;
}

/** The list itself. When another side or other games are picked, its covers go to their new places and sizes. Only a class sees the wall right before it changes. */
class Hanging extends Component<HangingProps> {
  override getSnapshotBeforeUpdate(before: HangingProps): HungBefore | null {
    return before.hungFor === this.props.hungFor ? null : hungBefore(this.props.list.current!);
  }

  override componentDidUpdate(_props: HangingProps, _state: unknown, before: HungBefore | null) {
    if (before) regrow(this.props.list.current!, before);
  }

  override render() {
    return (
      <ul ref={this.props.list} style={this.props.style}>
        {this.props.children}
      </ul>
    );
  }
}

type BrickPlace = { screen: Screen; columns: number; column: number; row: number; span: number; down: number; alone?: boolean };

interface BrickProps {
  game: GameCard;
  list: string;
  size: CoverSize;
  places: BrickPlace[];
  note: string | null;
  sign: ReactNode;
  hasCorners: boolean;
  more: ReactNode;
  first: boolean;
  side: Side;
}

function Brick({ game, list, size, places, note, sign, hasCorners, more, first, side }: BrickProps) {
  const path = withSide(gamePath(game), side);
  const style: Record<string, string> = {};
  for (const { screen, columns, column, row, span, down, alone } of places) {
    style[`--at-${screen}`] = `${row} / ${column} / span ${down} / span ${alone ? columns : span}`;
  }
  const alone = places.some((place) => place.alone);
  return (
    <li className="brick" data-game={game.id} data-size={size} data-alone={alone || undefined} style={{ ...(style as CSSProperties), ...coverArt(game.coverImageId) }}>
      <Link
        to={path}
        viewTransition
        className="tile"
        data-opened={isLastOpened(list, game.id) || undefined}
        onClick={(event) => markOpened(event.currentTarget, list, game.id)}
      >
        <Cover imageId={game.coverImageId} name={game.name} sizes={pictureSizes(places)} first={first} lit={size === 4} />
        <span className="caption">
          <span className="caption-words">
            <span className="game-name" data-long={isLong(game.name) || undefined} title={game.name}>
              <Name>{game.name}</Name>
              {/* The line may end at this space, so it stands outside of the year, which stays whole. */}
              {game.releaseYear && " "}
              {game.releaseYear && <small className="game-year">{game.releaseYear}</small>}
            </span>
            {size > 1 && <Sides game={game} side={side} />}
            {note && <span className="note" title={note}><bdi>{note}</bdi></span>}
            {more}
          </span>
          <Score game={game} side={side} look={size === 1 ? "line" : "ring"} />
        </span>
      </Link>
      {sign}
      {hasCorners && <Corners game={game} />}
    </li>
  );
}

function pictureSizes(places: BrickPlace[]): string {
  const share = Object.fromEntries(places.map((place) => [place.screen, place.span / place.columns]));
  const width = (screen: Screen) => `${Math.round(share[screen]! * 100)}vw`;
  const most = (part: number) => `calc(${Math.round(part * REACH.least)}px + ${Math.round(part * REACH.part * 100)}vw)`;
  return `(max-width: 652px) ${width("phone")}, (max-width: 1164px) ${width("tablet")}, min(${width("desk")}, ${most(share.desk!)})`;
}
