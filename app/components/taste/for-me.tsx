import { Link } from "react-router";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { useTaste } from "../../taste/store.ts";
import { Icon } from "../icons";

/**
 * Keeps a search by feel to what suits somebody. As long as too little is known
 * about them it leads to the page that asks what they have loved.
 */
export function ForMe({ on, side, onChange }: { on: boolean; side: Side; onChange: (on: boolean) => void }) {
  const { form } = useTaste();
  const label = (
    <>
      <Icon name="person" />
      For me
    </>
  );
  if (form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED) {
    return (
      <Link to={withSide("/for-you", side)} className="pill for-me" data-stop="">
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
