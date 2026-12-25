import type { CSSProperties, ReactNode } from "react";
import type { OwnWord } from "../../core/taste/verdicts.ts";
import { Icon } from "../components/icons";
import { sayWord } from "../taste/store.ts";
import { SAYS } from "../taste/words.ts";
import type { Sayable } from "./held.ts";
import { BY_KEY } from "./order.ts";

interface SignProps {
  word: OwnWord;
  game: Sayable;
  isSaid: boolean;
  /** It was said right now. */
  isNew: boolean;
  /** Tab comes here. On a cover the numbers say the same, so there it passes by. */
  hasTab: boolean;
  onSaid?: ((word: OwnWord) => void) | undefined;
  style?: CSSProperties;
  isShut?: boolean;
  isOver?: boolean;
  children?: ReactNode;
}

/** One sign that says one thing, on a cover and on a game's page. Pressed once more it takes it back. */
export function Sign({ word, game, isSaid, isNew, hasTab, onSaid, style, isShut = false, isOver = false, children }: SignProps) {
  return (
    <button
      type="button"
      className="own-sign"
      data-say={word}
      data-shut={isShut || undefined}
      data-over={isOver || undefined}
      data-just={isNew || undefined}
      data-stop={hasTab ? "" : undefined}
      tabIndex={hasTab ? undefined : -1}
      aria-pressed={isSaid}
      aria-label={SAYS[word].text}
      aria-keyshortcuts={`${BY_KEY.indexOf(word) + 1}`}
      style={style}
      onClick={() => {
        sayWord(game, word);
        onSaid?.(word);
      }}
    >
      <Icon name={SAYS[word].icon} />
      {children}
    </button>
  );
}
