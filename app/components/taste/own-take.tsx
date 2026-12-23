import type { ReactNode } from "react";
import { Link } from "react-router";
import { withSide } from "../../../core/catalog/query.ts";
import type { Verdict } from "../../../core/taste/verdicts.ts";
import type { OwnMatch } from "../../taste/answers.server.ts";
import { type Answered, useAnswer } from "../../taste/ask.ts";
import { useIsHere, useTaste, useVerdict } from "../../taste/store.ts";
import { butText, LEVEL_WORDS, whyText } from "../../taste/words.ts";
import { Icon } from "../icons";
import { useSide } from "../side";
import { type Sayable, SayButtons } from "./say";

/** How well a game fits whoever is looking at it. Before they have said anything there is nothing to ask. */
export function useOwnMatch(id: number): Answered<OwnMatch | null> {
  const isHere = useIsHere();
  const { form } = useTaste();
  return useAnswer("match", isHere && form.games.length > 0 ? form : null, { id });
}

const SAID: Record<Exclude<Verdict, "want">, string> = { loved: "You loved it", fine: "You found it fine", no: "It wasn’t for you" };

/**
 * What this game is to whoever is looking at it: what they said about it, or
 * how well it fits. It stands by the cover, in words and in a color of its
 * own, far from the score, which is what critics and players think.
 */
export function OwnTake({ game, own }: { game: Sayable; own: Answered<OwnMatch | null> }) {
  const verdict = useVerdict(game.id);
  return (
    <section className="own-take" aria-label="You and this game">
      <fieldset className="say-row" data-say-page={game.id} data-name={game.name}>
        <legend className="visually-hidden">What do you think of it?</legend>
        <SayButtons game={game} keys />
      </fieldset>
      <output className="take-words">
        <Words match={own.data ?? null} waiting={own.waiting} failed={own.failed} verdict={verdict} />
      </output>
    </section>
  );
}

function Words({ match, waiting, failed, verdict }: { match: OwnMatch | null; waiting: boolean; failed: boolean; verdict: Verdict | undefined }) {
  const side = useSide();
  const home = (text: string) => <Link to={withSide("/for-you", side)}>{text}</Link>;
  if (verdict && verdict !== "want") {
    return <Take title={SAID[verdict]}>{verdict === "loved" ? <>It shapes the {home("games for you")}.</> : <>That helps, too: it shapes the {home("games for you")}.</>}</Take>;
  }
  // While the answer is on its way the place is kept, so that nothing jumps.
  if (!match && waiting) return null;
  if (failed) return <Take title="Is it for you?">The answer didn’t arrive. Load the page again to ask once more.</Take>;
  if (!match || match.missing > 0) {
    return (
      <Take title="Is it for you?">
        {match ? `${["", "One more game", "Two more games"][match.missing] ?? "Three games"} you loved, and Goodplay can tell.` : "Say what you loved, and Goodplay can tell."} {home("Start here")}
      </Take>
    );
  }
  if (match.unknown || match.level === null) return <Take title="Is it for you?">Nobody has described this game yet, so there is nothing to compare.</Take>;
  const { like, shared, but } = match.why;
  const why = whyText({ like, shared, but: [] });
  return (
    <Take title={LEVEL_WORDS[match.level]} level={match.level}>
      {match.level === "hardly" && but.length > 0 ? null : why && <>{why}. </>}
      {but.length > 0 && (
        <span className="take-but">
          {match.level === "hardly" ? "It has" : "But also"} {butText(but)}.
        </span>
      )}
      {!why && but.length === 0 && "It has little to do with the games you know."}
    </Take>
  );
}

/** The play sign from the middle of the mark is whoever plays. */
function Take({ title, level, children }: { title: string; level?: string; children: ReactNode }) {
  return (
    <span className="take" data-level={level} key={title}>
      <b>
        <Icon name="play" />
        {title}
      </b>
      <span>{children}</span>
    </span>
  );
}
