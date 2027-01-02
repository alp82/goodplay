import type { ComponentProps, MouseEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { staysHere } from "../components/feel/press.ts";
import { noteEvent, sourceOf } from "../insight.ts";
import { useSide } from "../components/side";
import { isLastOpened, markOpened } from "../wall/opening.ts";
import { besideOnWall, nameAt } from "./beside.ts";
import type { Beside, From } from "./from.ts";
import { keyOf } from "./lying.ts";

type Opened = Pick<GameCard, "id" | "slug">;
export interface Place {
  /** Tells the lists of a page apart. A link without a cover needs none. */
  list?: string | undefined;
  name: string;
  beside: Beside[];
  from?: string | undefined;
}

/** Opens a game's page, and tells it where somebody comes from. */
export function useOpens(): (game: Opened, place: Place) => void {
  const { key, pathname, search } = useLocation();
  const navigate = useNavigate();
  const side = useSide();
  return (game, { list = "", name, beside, from: givenFrom }) => {
    // Whoever looks for the game that they are on is there, and came from elsewhere.
    if (gamePath(game) === pathname) return scrollTo({ top: 0 });
    const source = givenFrom ?? sourceOf(pathname, search);
    noteEvent("game_opened", { from: source, game_id: game.id });
    if (source === "search") noteEvent("search_result_opened", { via: "list", game_id: game.id });
    const from: From = { at: keyOf(key, pathname), path: pathname + search, name, list, beside };
    void navigate(withSide(gamePath(game), side), { state: { from } });
  };
}

type Rest = Omit<ComponentProps<typeof Link>, "to" | "viewTransition">;

interface GameLinkProps extends Rest {
  game: Opened;
  list?: string;
  from?: string;
  /** Where its cover hangs, when that isn't in the link itself. It flies back there. */
  hangs?: () => HTMLElement | null;
  /** Where it flies from, when that is somewhere else. Without a list nothing flies, because what somebody pressed is gone by then. */
  flies?: () => HTMLElement | null;
}

/** The one way to a game's page. Its cover flies there from the link, and the page knows the way back. */
export function GameLink({ game, list, from, hangs, flies, onClick, ...rest }: GameLinkProps) {
  const opens = useOpens();
  const side = useSide();
  const press = (event: MouseEvent<HTMLAnchorElement>) => {
    onClick?.(event);
    if (event.defaultPrevented || event.button !== 0 || !staysHere(event)) return;
    event.preventDefault();
    const link = event.currentTarget;
    const cover = hangs?.() ?? link;
    const place = { list, name: nameAt(link), beside: list ? besideOnWall(cover) : [], from };
    markOpened(list ? cover : null, { list: list ?? "", gameId: game.id, from: flies?.() ?? (list ? cover : null) });
    opens(game, place);
  };
  return <Link {...rest} to={withSide(gamePath(game), side)} data-opened={(list && isLastOpened(list, game.id)) || undefined} onClick={press} />;
}
