import { useCallback, useEffect, useRef } from "react";
import { Link, useNavigation } from "react-router";
import type { StartPage } from "../../../core/catalog/overview.ts";
import type { FeelAnswer, Idea } from "../../feel/ideas.server.ts";
import { forMe, isEmptyMix, type Mix, mixPath, withWish } from "../../feel/query.ts";
import { guessPath } from "../../feel/rounds.ts";
import { useVeil } from "../../word-planet/seen.ts";
import { Icon } from "../icons";
import { SideSwitch, useSide } from "../side";
import { ForMe } from "../taste/for-me";
import { FirstGames } from "./first-games";
import { FoundGames } from "./found-games";
import { Ideas } from "./ideas";
import type { useChanges } from "./use-changes.ts";
import { SpoilerEye } from "./veil";

interface Props {
  /** The search that these games answer. A word that is open on the planet is one, too, and doesn't stand in the sentence. */
  answers: Mix;
  answer: Pick<FeelAnswer, "games" | "ideas" | "like" | "total" | "pageCount" | "searched">;
  /** What hangs there before anybody asks for something. */
  first: StartPage | null;
  page: number;
  /** What stands above the games, and whether anybody can see it: the sentence on the line says it already. */
  title: string;
  isTitled: boolean;
  /** There is a game to guess. It stands where nothing is asked for yet. */
  guesses: boolean;
  changes: ReturnType<typeof useChanges>;
  platforms: { slug: string; name: string }[];
  taste: { suits: boolean; isStranger: boolean; own: "comes" | "failed" | null };
  /** The words that are open on the planet. A search hides nothing. */
  open: string[];
  /** Shows all that is hidden, or hides it again. */
  onLift: () => void;
  /** The address of another page of the same games. */
  to: (page: number) => string;
}

/** The games, with a few ideas for how the search could go on. Before anybody asks for something these are well-known ones, and the ideas are good places to begin. */
export function Answer({ answers, answer: { games, ideas, like, total, pageCount, searched }, first, page, title, isTitled, guesses, changes, platforms, taste: { suits, isStranger, own }, open, onLift, to }: Props) {
  const { mix, labels, latest, go, pickSide } = changes;
  const side = useSide();
  const isBusy = useNavigation().state === "loading";
  const { wall, point } = usePointing();
  const veil = useVeil(open);
  return (
    <>
      <div className={isTitled ? "title-line" : "visually-hidden"}>
        <h1>{title}</h1>
        {veil && <SpoilerEye isAll={veil.isAll} onPress={onLift} />}
        {guesses && (
          <Link to={guessPath(side)} className="pill" data-stop="">
            <Icon name="cards" />
            Guess the game
          </Link>
        )}
      </div>
      <div className="feel-tools">
        <Ideas search={mixPath(answers)} rows={ideas} compared={mix.like.length > 0} labels={labels} onTake={(wish) => go(withWish(isEmptyMix(latest.current) ? { ...answers, among: latest.current.among } : latest.current, wish))} onPoint={point} />
        <div className="seek-rest">
          <SideSwitch onPick={pickSide} />
          {!isEmptyMix(mix) && <ForMe on={suits} isStranger={isStranger} side={side} wish={mixPath(forMe(mix, true), { side })} onChange={(on) => go(forMe(latest.current, on))} />}
        </div>
      </div>
      {first ? (
        <FirstGames page={first} isBusy={isBusy} />
      ) : (
        <FoundGames
          ref={wall} mix={answers} page={page} games={games} total={total} pageCount={pageCount} searched={searched} like={like} labels={labels} platforms={platforms} side={side}
          own={own} isBusy={isBusy} to={to} onChange={(change) => go(change(latest.current), { focus: null })} veil={veil}
        />
      )}
    </>
  );
}

/** What an idea would bring stays bright. Plain DOM, because the wall itself doesn't change. */
function usePointing() {
  const wall = useRef<HTMLDivElement>(null);
  const pointed = useRef<Idea | null>(null);
  const point = useCallback((idea: Idea | null) => {
    if (pointed.current === idea) return;
    pointed.current = idea;
    const has = new Set(idea?.has);
    for (const brick of wall.current?.querySelectorAll<HTMLElement>(".brick[data-game]") ?? []) {
      const fits = idea !== null && has.has(Number(brick.dataset.game)) === (idea.amount === "more" || idea.amount === "lots");
      brick.toggleAttribute("data-away", idea !== null && !fits);
    }
  }, []);
  // "Back" takes away the idea that has the focus, and nothing else says so.
  useEffect(() => {
    const goesBack = () => point(null);
    addEventListener("popstate", goesBack);
    return () => removeEventListener("popstate", goesBack);
  }, [point]);
  return { wall, point };
}
