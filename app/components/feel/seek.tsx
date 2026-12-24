import { useCallback } from "react";
import { Link } from "react-router";
import type { FilterOption } from "../../../core/catalog/overview.ts";
import type { Idea } from "../../feel/ideas.server.ts";
import { type Amount, isEmptyMix, type Mix, forMe, mixPath, sentence, turned, withoutGame, withoutWish, withWish } from "../../feel/query.ts";
import { guessPath } from "../../feel/rounds.ts";
import { Icon } from "../icons";
import { SideSwitch, useSide } from "../side";
import { ForMe } from "../taste/for-me";
import { AmongFilters } from "./among";
import { Field } from "./field";
import { Flow } from "./flow";
import { Ideas } from "./ideas";
import { LineGame, LineWord } from "./line";
import { staysHere } from "./press.ts";
import type { useChanges } from "./use-changes.ts";

interface SeekProps {
  changes: ReturnType<typeof useChanges>;
  /** The search that the page has answered. The ideas belong to it. */
  answered: Mix;
  ideas: Idea[][];
  /** The games that the search starts from, as far as the page knows them. */
  like?: Parameters<typeof LineGame>[0]["game"][];
  platforms: FilterOption[];
  /** There is a game to guess. */
  guesses: boolean;
  /** Whether it is kept to somebody's own taste, and whether that is known. */
  taste?: { suits: boolean; isStranger: boolean };
  /** Somebody looks at an idea. */
  onPoint?: (idea: Idea | null) => void;
}

const NOBODY_LOOKS = () => {};

/** What the search says in one sentence. */
export const saysOf = ({ mix, labels }: Pick<ReturnType<typeof useChanges>, "mix" | "labels">, like: { name: string }[], suits: boolean) =>
  sentence(mix, like.map(({ name }) => name), labels) + (suits ? ", for your taste" : "");

/** The search by feel: the question or the sentence, the field in it, and a few ideas for how it could go on. */
export function Seek({ changes, answered, ideas, like = [], platforms, guesses, taste = { suits: false, isStranger: false }, onPoint = NOBODY_LOOKS }: SeekProps) {
  const { mix, labels, latest, go, pickSide } = changes;
  const side = useSide();
  const empty = isEmptyMix(mix);
  const compared = mix.like.length > 0;
  const says = saysOf(changes, like, taste.suits);
  const from = mix.like.flatMap((id) => like.find((game) => game.id === id) ?? []);
  const set = useCallback((key: string, amount: Amount) => go(withWish(latest.current, { key, amount }), { turning: key }), [go, latest]);
  const turn = useCallback(
    (key: string, steps: number) => {
      const wish = latest.current.wishes.find((one) => one.key === key);
      if (wish && turned(wish, steps) !== wish.amount) set(key, turned(wish, steps));
    },
    [set, latest],
  );
  const drop = useCallback(
    (key: string) => {
      const { wishes } = latest.current;
      const at = wishes.findIndex((wish) => wish.key === key);
      go(withoutWish(latest.current, key), { focus: (wishes[at + 1] ?? wishes[at - 1])?.key ?? null });
    },
    [go, latest],
  );
  const dropGame = (id: number) => go(withoutGame(latest.current, id), { focus: latest.current.wishes[0]?.key ?? null });
  const backspace = () => {
    const { like: games, wishes } = latest.current;
    if (wishes.length > 0) go(withoutWish(latest.current, wishes.at(-1)!.key));
    else if (games.length > 0) go(withoutGame(latest.current, games.at(-1)!));
  };
  return (
    <header className="seek" data-empty={empty || undefined}>
      <h1 className={empty ? "seek-asks" : "visually-hidden"}>{empty ? "What do you feel like playing?" : says}</h1>
      <Flow className="line" says={says}>
        {from.map((game, index) => (
          <LineGame
            key={game.id}
            game={game}
            lead={index === 0 ? "Like" : "and"}
            after={mix.wishes.length > 0 && index === from.length - 1 ? "but" : ""}
            side={side}
            onDrop={() => dropGame(game.id)}
          />
        ))}
        {mix.wishes.map((wish) => (
          <LineWord key={wish.key} wish={wish} compared={compared} labels={labels} onTurn={turn} onSet={set} onDrop={drop} />
        ))}
        <Field mix={mix} alone={empty} onChange={(change, names) => go(change(latest.current), { names })} onBackspace={backspace} />
      </Flow>
      <div className="seek-below">
        {empty && guesses && (
          <Link to={guessPath(side)} className="pill" data-stop="">
            <Icon name="cards" />
            Guess the game
          </Link>
        )}
        <Ideas search={mixPath(answered)} rows={ideas} compared={compared} labels={labels} onTake={(wish) => go(withWish(latest.current, wish))} onPoint={onPoint} />
        <div className="seek-rest">
          {!empty && (
            <Link
              to={mixPath({ like: [], wishes: [], among: mix.among }, { side })}
              className="pill seek-again"
              onClick={(event) => {
                if (!staysHere(event)) return;
                event.preventDefault();
                go({ like: [], wishes: [], among: latest.current.among }, { focus: null });
              }}
              data-stop=""
            >
              Start over
            </Link>
          )}
          <SideSwitch onPick={pickSide} />
          <AmongFilters mix={mix} side={side} platforms={platforms} onChange={(among) => go({ ...latest.current, among })} />
          {!empty && <ForMe on={taste.suits} isStranger={taste.isStranger} side={side} wish={mixPath(forMe(mix, true), { side })} onChange={(on) => go(forMe(latest.current, on))} />}
        </div>
      </div>
    </header>
  );
}
