import { useSyncExternalStore } from "react";
import { type Verdict, VERDICTS } from "../../../core/taste/verdicts.ts";
import { sayOf, useJustSaid, useOwnWords } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import { Icon } from "../icons";
import { Pixels } from "../pixels";

export interface Sayable {
  id: number;
  name: string;
  coverImageId?: string | null;
}

/** `on` is the page that it was asked on: with the button Back somebody can leave it while the sheet is open. */
let asked: { game: Sayable; on: string } | null = null;
const listeners = new Set<() => void>();

/** Opens the sheet where somebody says what they think of a game. */
export function askAbout(game: Sayable | null) {
  asked = game && { game, on: location.pathname };
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => void listeners.delete(listener);
};
export const useAskedAbout = () => useSyncExternalStore(subscribe, () => asked, () => null);

/**
 * What somebody said about a game, on the corner of its cover. On a phone it
 * is also the button to say it, because there is nothing to point with. The
 * keyboard has the numbers 1 to 4 on every cover, so Tab doesn't stop here.
 */
export function SayCorner({ game }: { game: Sayable }) {
  const { opinion, state } = useOwnWords(game.id);
  // Whoever wants to play a game that they have an opinion about said so later.
  const verdict = state === "want" ? state : opinion;
  const just = useJustSaid(game.id, verdict);
  return (
    <button
      type="button"
      tabIndex={-1}
      className="say-corner"
      data-verdict={verdict}
      data-just={just > 0 || undefined}
      onClick={() => askAbout(game)}
      aria-haspopup="dialog"
      aria-label={verdict ? `You said: ${SAYS[verdict].text}. Change it for ${game.name}` : `Say what you think of ${game.name}`}
    >
      <span className="say-badge" key={verdict}>
        <Icon name={verdict ? SAYS[verdict].icon : "heart"} />
      </span>
      {verdict === "loved" && just > 0 && <Pixels key={just} effect="love" />}
    </button>
  );
}

interface SayButtonsProps {
  game: Sayable;
  /** Shows the number of the key beside each word. */
  keys?: boolean;
  /** The buttons are reached in another way, so Tab passes them by. */
  skipped?: boolean;
  onSaid?: (verdict: Verdict) => void;
}

/** The four things that somebody can say. Pressing the same one again takes it back. */
export function SayButtons({ game, keys = false, skipped = false, onSaid }: SayButtonsProps) {
  const { opinion, state } = useOwnWords(game.id);
  const latest = state === "want" ? state : opinion;
  const just = useJustSaid(game.id, latest);
  const isSaid = (one: Verdict) => (one === "want" ? state : opinion) === one;
  return VERDICTS.map((one, index) => (
    <button
      key={one}
      type="button"
      className="say-button"
      data-verdict={one}
      data-just={(one === latest && just > 0) || undefined}
      aria-pressed={isSaid(one)}
      aria-keyshortcuts={keys ? `${index + 1}` : undefined}
      tabIndex={skipped ? -1 : undefined}
      data-stop={skipped ? undefined : ""}
      onClick={() => {
        sayOf(game, one);
        onSaid?.(one);
      }}
    >
      <span className="say-sign">
        <Icon name={SAYS[one].icon} />
        {/* Pixels fly when somebody loves a game. Whatever else they say is said quietly. */}
        {one === "loved" && one === latest && just > 0 && <Pixels key={just} effect="love" />}
      </span>
      <span className="say-word">
        <span>{SAYS[one].text}</span>
        {keys && <kbd aria-hidden="true">{index + 1}</kbd>}
      </span>
    </button>
  ));
}
