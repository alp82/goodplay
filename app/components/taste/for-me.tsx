import type { CSSProperties } from "react";
import { Link } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { useTaste } from "../../taste/store.ts";
import { Icon } from "../icons";

/** Finding by feel, for somebody: the button that adds "and for me" to the sentence. */
export function ForMeButton({ on, onChange }: { on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" className="pill for-me" aria-pressed={on} onClick={() => onChange(!on)} data-stop="">
      <Icon name="play" />
      For me
    </button>
  );
}

/** The end of the sentence. A tap on it shows what Goodplay thinks somebody goes for. */
export function ForMeWord({ side, onDrop }: { side: Side; onDrop: () => void }) {
  return (
    <li className="word start me" data-amount="more">
      <span className="lead" data-flow="me lead" aria-hidden="true">
        and
      </span>
      <Link to={withSide("/for-you", side)} className="start-game" data-flow="me" data-scales="" data-stop="" title="What Goodplay knows about you" style={{ "--letters": 6 } as CSSProperties}>
        for me
      </Link>
      <span className="turner">
        <button type="button" data-turn="away" onClick={onDrop} aria-label="Take away: for me">
          <Icon name="close" />
        </button>
      </span>
    </li>
  );
}

/** What it means, or why it means nothing yet. */
export function ForMeSays({ own, side }: { own: boolean; side: Side }) {
  const { form } = useTaste();
  if (own) return <span>What suits you comes first, and games you know stay out.</span>;
  const missing = ENOUGH_LOVED - form.games.filter(({ verdict }) => verdict === "loved").length;
  if (missing <= 0) return <span>This wall is for everybody: the one for you didn’t arrive.</span>;
  return (
    <span>
      Goodplay doesn’t know you yet, so this wall is for everybody.{" "}
      <Link to={withSide("/for-you", side)} className="me-start">
        Say {missing === ENOUGH_LOVED ? "three games" : missing === 1 ? "one more game" : "two more games"} you loved
      </Link>
    </span>
  );
}
