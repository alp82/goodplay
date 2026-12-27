import { Fragment, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { withSide } from "../../../core/catalog/query.ts";
import type { Verdict } from "../../../core/taste/verdicts.ts";
import type { OwnMatch } from "../../taste/answers.server.ts";
import { type Answered, useAnswer } from "../../taste/ask.ts";
import { useIsHere, useTaste, useVerdict } from "../../taste/store.ts";
import type { CameFrom } from "../../taste/way-back.ts";
import { butText, LEVEL_WORDS, whyText } from "../../taste/words.ts";
import type { Sayable } from "../../corners/held.ts";
import { SignsOnPage } from "../../corners/on-page";
import { useSide } from "../side";
import * as say from "../../texts/frame.tsx";
import * as fitsSay from "../../texts/fits.ts";
import { tryAgain } from "../../texts/frame.tsx";

/** How well a game fits whoever is looking at it. Before they have said anything there is nothing to ask. */
export function useOwnMatch(id: number): Answered<OwnMatch | null> {
  const isHere = useIsHere();
  const { form } = useTaste();
  return useAnswer("match", isHere && form.games.length > 0 ? form : null, { id });
}

/**
 * What this game is to whoever is looking at it: what they said about it, or
 * how well it fits. It stands by the cover, in words and in a color of its
 * own, far from the score, which is what critics and players think.
 */
export function OwnTake({ game, own }: { game: Sayable; own: Answered<OwnMatch | null> }) {
  const verdict = useVerdict(game.id);
  return (
    <section className="own-take" aria-label={fitsSay.youAndThis}>
      <SignsOnPage key={game.id} game={game} />
      <output className="take-words">
        <Words match={own.data ?? null} waiting={own.waiting} failed={own.failed} again={own.again} verdict={verdict} />
      </output>
    </section>
  );
}

function Words({ match, waiting, failed, again, verdict }: { match: OwnMatch | null; waiting: boolean; failed: boolean; again: () => void; verdict: Verdict | undefined }) {
  const side = useSide();
  const { pathname, search } = useLocation();
  const home = (text: string, state?: CameFrom) => <Link to={withSide("/for-you", side)} state={state}>{text}</Link>;
  if (verdict && verdict !== "want") return <Take title={fitsSay.takes[verdict]}>{home(say.gamesForYou)}</Take>;
  // While the answer is on its way the place is kept, so that nothing jumps.
  if (!match && waiting) return null;
  if (failed) {
    return (
      <Take title={fitsSay.forYou}>
        {fitsSay.answerMissing}{" "}
        <button type="button" className="link" onClick={again}>
          {tryAgain}
        </button>
      </Take>
    );
  }
  if (!match || match.missing > 0) return <Take title={fitsSay.forYou}>{home(fitsSay.pickMore(match?.missing ?? 3), { back: { to: `${pathname}${search}`, says: fitsSay.backToGame } })}</Take>;
  if (match.unknown || match.level === null) return <Take title={LEVEL_WORDS.unknown}>{fitsSay.gameNotDescribed}</Take>;
  const { like, shared, but } = match.why;
  const why = whyText({ like, shared, but: [] });
  return (
    <Take title={LEVEL_WORDS[match.level]} level={match.level}>
      {why && !(match.level === "hardly" && but.length > 0) && (
        <>
          <Lit text={why} words={shared} as="yours" />.{" "}
        </>
      )}
      {but.length > 0 && (
        <span className="take-but">
          {match.level === "hardly" ? fitsSay.itHas : fitsSay.butAlso} <Lit text={butText(but)} words={but.map(({ word }) => word)} as="off" />.
        </span>
      )}
      {!why && but.length === 0 && fitsSay.littleToDo}
    </Take>
  );
}

/** Words have the color here that they have among the game's own words beside the cover, so that one shows what the other means. */
function Lit({ text, words, as }: { text: string; words: string[]; as: "yours" | "off" }) {
  const at = (word: string) => text.toLowerCase().indexOf(word.toLowerCase());
  const found = words.filter((word) => at(word) >= 0).toSorted((a, b) => at(a) - at(b));
  const ends = found.map((word) => at(word) + word.length);
  return (
    <>
      {found.map((word, index) => (
        <Fragment key={word}>
          {text.slice(ends[index - 1] ?? 0, at(word))}
          <span data-taste={as}>{text.slice(at(word), ends[index])}</span>
        </Fragment>
      ))}
      {text.slice(ends.at(-1) ?? 0)}
    </>
  );
}

function Take({ title, level, children }: { title: string; level?: string; children: ReactNode }) {
  return (
    <span className="take" data-level={level} key={title}>
      <b>{title}</b>
      <span>{children}</span>
    </span>
  );
}
