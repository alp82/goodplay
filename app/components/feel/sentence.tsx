import { type ReactNode, useCallback } from "react";
import { type Amount, isEmptyMix, sentence, turned, withoutGame, withoutWish, withWish } from "../../feel/query.ts";
import type { Side } from "../../../core/catalog/query.ts";
import { Field } from "./field";
import { Flow } from "./flow";
import { LineGame, LineWord } from "./line";
import type { useChanges } from "./use-changes.ts";
import * as say from "../../texts/feel.ts";

type Changes = ReturnType<typeof useChanges>;
export type LikeGame = Parameters<typeof LineGame>[0]["game"];

/** What the search says in one sentence. */
export const saysOf = ({ mix, labels }: Pick<Changes, "mix" | "labels">, like: { name: string }[], suits: boolean) =>
  sentence(mix, like.map(({ name }) => name), labels) + (suits ? say.forTaste : "");

interface SentenceProps {
  changes: Changes;
  /** The games that the search starts from, as far as the page knows them. */
  like: LikeGame[];
  says: string;
  side: Side;
  /** What stands before the field, and could be the next part of the sentence. */
  offer?: ReactNode;
}

/** The sentence that says what somebody looks for. Each word in it opens a menu, and at its end one goes on in one's own words. */
export function Sentence({ changes, like, says, side, offer }: SentenceProps) {
  const { mix, labels, latest, go } = changes;
  const compared = mix.like.length > 0;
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
    <Flow className="sentence" says={says}>
      {from.map((game, index) => (
        <LineGame key={game.id} game={game} lead={index === 0 ? say.likeWord : say.and} after={mix.wishes.length > 0 && index === from.length - 1 ? say.but : ""} side={side} onDrop={() => dropGame(game.id)} />
      ))}
      {mix.wishes.map((wish) => (
        <LineWord key={wish.key} wish={wish} compared={compared} labels={labels} onTurn={turn} onSet={set} onDrop={drop} />
      ))}
      {offer}
      <Field mix={mix} alone={isEmptyMix(mix)} isSecond={Boolean(offer)} onChange={(change, names) => go(change(latest.current), { names })} onBackspace={backspace} />
    </Flow>
  );
}
