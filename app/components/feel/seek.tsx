import { Link } from "react-router";
import type { FilterOption } from "../../../core/catalog/overview.ts";
import type { Idea } from "../../feel/ideas.server.ts";
import { isEmptyMix, withWish } from "../../feel/query.ts";
import { guessPath } from "../../feel/rounds.ts";
import { Icon } from "../icons";
import { SideSwitch, useSide } from "../side";
import { AmongFilters } from "./among";
import { Ideas } from "./ideas";
import { saysOf, Sentence } from "./sentence";
import type { useChanges } from "./use-changes.ts";

interface SeekProps {
  changes: ReturnType<typeof useChanges>;
  ideas: Idea[][];
  platforms: FilterOption[];
  /** There is a game to guess. */
  guesses: boolean;
}

const NOBODY_LOOKS = () => {};

/** Where a search by feel begins on the start page: the question, the field, and a few ideas. Whatever is said first leads to the page with the answers, and stands here already on the way there. */
export function Seek({ changes, ideas, platforms, guesses }: SeekProps) {
  const { mix, labels, latest, go, pickSide } = changes;
  const side = useSide();
  const empty = isEmptyMix(mix);
  const says = saysOf(changes, [], false);
  return (
    <header className="seek" data-empty={empty || undefined}>
      <h1 className={empty ? "seek-asks" : "visually-hidden"}>{empty ? "What do you feel like playing?" : says}</h1>
      <Sentence changes={changes} like={[]} says={says} side={side} />
      <div className="seek-below">
        {empty && guesses && (
          <Link to={guessPath(side)} className="pill" data-stop="">
            <Icon name="cards" />
            Guess the game
          </Link>
        )}
        <Ideas search="" rows={ideas} compared={false} labels={labels} onTake={(wish) => go(withWish(latest.current, wish))} onPoint={NOBODY_LOOKS} />
        <div className="seek-rest">
          <SideSwitch onPick={pickSide} />
          <AmongFilters mix={mix} side={side} platforms={platforms} onChange={(among) => go({ ...latest.current, among })} />
        </div>
      </div>
    </header>
  );
}
