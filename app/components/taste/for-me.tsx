import { Link } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { useTaste } from "../../taste/store.ts";
import type { CameFrom } from "../../taste/way-back.ts";
import { Icon } from "../icons";
import * as say from "../../texts/sentence.ts";

interface ForMeProps {
  on: boolean;
  /** It was asked for, and the games that somebody loves say too little yet. */
  isStranger: boolean;
  side: Side;
  /** Where the same search hangs for somebody's own taste. */
  wish: string;
  onChange: (on: boolean) => void;
}

/**
 * Keeps a search by feel to what suits somebody. As long as too little is known
 * about them it leads to the page that asks what they have loved, and that one leads back.
 */
export function ForMe({ on, isStranger, side, wish, onChange }: ForMeProps) {
  const { form } = useTaste();
  const label = (
    <>
      <Icon name="person" />
      {say.yourTaste}
    </>
  );
  if (isStranger || form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED) {
    return (
      <Link to={withSide("/for-you", side)} state={{ back: { to: wish, says: say.backToSearch } } satisfies CameFrom} className="pill for-me" data-stop="">
        {label}
      </Link>
    );
  }
  return (
    <button type="button" className="pill for-me" aria-pressed={on} onClick={() => onChange(!on)} data-stop="">
      {label}
    </button>
  );
}
