import { useState } from "react";
import { Link } from "react-router";
import { SORTS, withSide } from "../../../core/catalog/query.ts";
import { ENOUGH_LOVED, type TasteForm } from "../../../core/taste/verdicts.ts";
import { useAnswer } from "../../taste/ask.ts";
import type { ListState } from "../../taste/list.ts";
import { useIsHere, useTaste } from "../../taste/store.ts";
import { useSide } from "../side";
import { Wall } from "../wall";
import { KnownBefore } from "./known-before";
import "../../own-row.css";

/** A phone shows the first three. */
const IN_THE_ROW = 6;

const whoIs = ({ link }: ListState) => (link?.is === "in" ? link.account : (link?.is ?? "guest"));

/**
 * The first games for somebody who has said what they love, above those for
 * everybody. Whether it is there is decided when they come: a row that came up
 * later would push the page away under their hands.
 */
export function OwnRow() {
  const isHere = useIsHere();
  const list = useTaste();
  const side = useSide();
  const [came, setCame] = useState<{ who: string; form: TasteForm | null } | null>(null);
  if (isHere && !came) setCame({ who: whoIs(list), form: list.form.games.filter(({ verdict }) => verdict === "loved").length < ENOUGH_LOVED ? null : list.form });
  // Whoever leaves or wants to be forgotten takes their games along.
  if (came && (!came.form || list.form.games.length === 0 || whoIs(list) !== came.who)) return null;
  return (
    <div className="own-row" data-server={!came || undefined} suppressHydrationWarning>
      {!came && <KnownBefore />}
      <section>
        <header className="section-head">
          <h2>For you</h2>
          <p>
            <Link to={withSide("/for-you", side)}>All games for you</Link>
          </p>
        </header>
        <div className="own-row-games">{came?.form && <Games form={came.form} />}</div>
      </section>
      <h2>{SORTS.popular}</h2>
    </div>
  );
}

/** The same question as on "For you", so that page is there at once. What somebody says here changes nothing under their hands. */
function Games({ form }: { form: TasteForm }) {
  const { data, failed, again } = useAnswer("games", form, { search: "", kind: null });
  if (failed) {
    return (
      <p className="taste-failed" role="alert">
        Your games didn’t arrive.{" "}
        <button type="button" className="link" onClick={again}>
          Try again
        </button>
      </p>
    );
  }
  const games = data?.games.filter(({ unsure, longShot }) => !unsure && !longShot).slice(0, IN_THE_ROW) ?? [];
  return games.length > 0 && <Wall games={games} name="own-row" inOrder sizeOf={() => 1} />;
}
