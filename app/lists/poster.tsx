import { createContext, use, type ComponentProps } from "react";
import { GameLink } from "../back/game-link";
import { staysHere } from "../components/feel/press";
import { Art } from "./art";
import type { Game } from "./model";

export interface Spot {
  book: string;
  top: number;
  page?: number;
  pages?: Record<number, number>;
  at?: number;
  left?: number;
  plain?: boolean;
  picture?: boolean;
}
export const Reading = createContext<Pick<Spot, "book" | "picture" | "plain">>({ book: "" });

interface PosterProps extends Omit<ComponentProps<typeof GameLink>, "game"> {
  game: Game;
  position?: Pick<Spot, "page" | "pages" | "at">;
}

// Save on the list's own history entry before GameLink opens the game. A reload
// can discard the sleeping page, but leaves this entry and the game's way back.
export function Poster({ game, children, position, onClick, ...rest }: PosterProps) {
  const reading = use(Reading);
  return (
    <GameLink
      game={game}
      className="jacket"
      list="posters"
      title={game.note || game.name}
      draggable={false}
      {...rest}
      onClick={(event) => {
        onClick?.(event);
        if (event.defaultPrevented || !staysHere(event)) return;
        const left = event.currentTarget.closest(".print")?.querySelector(".ranks")?.scrollLeft;
        const spot = { ...reading, ...position, top: scrollY, left };
        history.replaceState({ ...history.state, usr: { ...history.state?.usr, spot } }, "");
      }}
    >
      {children ?? <Art g={game} />}
    </GameLink>
  );
}
