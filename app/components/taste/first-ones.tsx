import { Link } from "react-router";
import { idsIn, type TasteForm } from "../../../core/taste/verdicts.ts";
import type { OwnGame } from "../../taste/answers.server.ts";
import { Wall } from "../wall";
import * as say from "../../texts/frame.tsx";

const FIRST_ONES = 6;
const doubt = ({ unsure, longShot }: OwnGame) => (unsure ? 2 : Number(longShot));

/** Below what somebody has said stand the surest games for them. `beside` is what the page shows: with all of those games there, nobody needs the first ones. */
export function FirstOnes({ beside, from, form, to }: { beside: string; from: { games: OwnGame[] } | null | undefined; form: TasteForm; to: string }) {
  const said = idsIn(form);
  const first = (from?.games ?? []).filter(({ id }) => !said.has(id)).toSorted((one, other) => doubt(one) - doubt(other)).slice(0, FIRST_ONES);
  if (beside === "games" || first.length === 0) return null;
  return (
    <section className="own-row">
      <h2><Link to={to}>{say.gamesForYou}</Link></h2>
      <Wall games={first} name="own-row" inOrder sizeOf={() => 1} />
    </section>
  );
}
