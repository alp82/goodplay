import { useMemo, useState } from "react";
import { idsIn, type TasteForm } from "../../../core/taste/verdicts.ts";
import { useIsHeld } from "../../corners/held.ts";
import type { Portrait } from "../../taste/answers.server.ts";
import { useAnswer } from "../../taste/ask.ts";
import { OWN_LISTS, type OwnListName, ownLists } from "../../taste/own-lists.ts";
import { SAYS, YOU_LOVED } from "../../taste/words.ts";
import { SaveThem } from "../account/save-them";
import { Icon } from "../icons";
import { Wall } from "../wall";
import { Words } from "./portrait";

/** A game that somebody says something about keeps its place in the lists while a hand is on a cover. So "Finished" doesn't take it away before they can say how it was. */
export function useHung(form: TasteForm): TasteForm {
  const isHeld = useIsHeld();
  const [hung, setHung] = useState(form);
  if (!isHeld && hung !== form) setHung(form);
  return isHeld ? hung : form;
}

/** Everything that somebody has said, beside the words that came from it, to look through and to change. */
export function YourGames({ form, portrait, onRate }: { form: TasteForm; portrait: Portrait | undefined; onRate: () => void }) {
  const lists = useMemo(() => ownLists(form), [form]);
  return (
    <>
      <button type="button" className="pill rate-more" onClick={onRate} data-stop="">
        <Icon name="plus" />
        Rate more games
      </button>
      <SaveThem />
      {OWN_LISTS.map((name) => <SaidList key={name} form={form} name={name} said={lists[name]} words={name === "no" ? portrait?.against : undefined} />)}
    </>
  );
}

const LARGE: (OwnListName | "want")[] = ["want", "playing", "loved"];
const MOST_IN_A_LIST = 60;

interface SaidListProps {
  form: TasteForm;
  name: OwnListName | "want";
  /** The newest first. */
  said: number[];
  words?: Portrait["against"] | undefined;
}

/** Games that somebody has said the same about. It has the sign of the button that said it. */
export function SaidList({ form, name, said, words = [] }: SaidListProps) {
  const ids = useMemo(() => [...idsIn(form)], [form]);
  // The order doesn't matter here, so taking something back asks for nothing new.
  const answer = useAnswer("cards", form, { games: ids.toSorted((a, b) => a - b) });
  const cards = useMemo(() => new Map(answer.data?.map((card) => [card.id, card])), [answer.data]);
  const [all, setAll] = useState(false);
  const games = said.slice(0, all ? undefined : MOST_IN_A_LIST).flatMap((id) => cards.get(id) ?? []);
  if (said.length === 0) return null;
  return (
    <section className="said-list">
      {/* With only one list on the page, its name stands above it already. */}
      {name !== "want" && (
        <h2 data-verdict={name}>
          <Icon name={SAYS[name].icon} />
          {name === "loved" ? YOU_LOVED : SAYS[name].text} <small>{said.length.toLocaleString("en")}</small>
        </h2>
      )}
      {words.length > 0 && (
        <p className="traits">
          <Words words={words} of="no" />
        </p>
      )}
      {games.length > 0 && <Wall games={games} name={name} inOrder sizeOf={() => (LARGE.includes(name) ? 2 : 1)} />}
      {said.length > MOST_IN_A_LIST && !all && (
        <p className="more">
          <button type="button" className="button quiet" onClick={() => setAll(true)}>
            All {said.length.toLocaleString("en")}
          </button>
        </p>
      )}
    </section>
  );
}
