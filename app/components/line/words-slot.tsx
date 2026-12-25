import { useCallback, useState } from "react";
import type { CatalogQuery } from "../../../core/catalog/query.ts";
import type { Feels } from "../../charts/charts.server.ts";
import { Slot } from "./slot";
import type { Change } from "./use-wish.ts";
import type WordsPanelType from "./words-panel";

/** One thing that somebody has chosen of how a game feels. The sentence has no slug. */
export interface ChosenNow {
  slug: string | null;
  text: string;
}

/** What is chosen now, also while the page that knows its name is still on the way. */
export function chosenNow({ words, feel }: CatalogQuery, feels: Feels): ChosenNow[] {
  const known = new Map(feels.words.map(({ slug, text }) => [slug, text]));
  return [
    ...(feel && feels.feeling ? [{ slug: null, text: feels.feeling }] : []),
    ...(words ?? []).map((slug) => ({ slug, text: known.get(slug) ?? slug.replaceAll("-", " ") })),
  ];
}

interface Props {
  query: CatalogQuery;
  chosen: ChosenNow[];
  isTooMuch: boolean;
  onTry: (change: Partial<CatalogQuery> | null) => void;
  onChoose: (change: Change) => void;
}

/** What a game has to feel like. Its panel has all words of the planet of words, and they come when somebody goes near it. */
export function WordsSlot({ query, chosen, isTooMuch, onTry, onChoose }: Props) {
  const [Panel, setPanel] = useState<typeof WordsPanelType | null>(null);
  const bring = useCallback(() => void import("./words-panel").then((module) => setPanel(() => module.default), () => {}), []);
  const [first, ...others] = chosen;
  const says = first ? first.text + (others.length > 0 ? ` +${others.length}` : "") : "";
  return (
    <span className="line-words" onPointerEnter={bring} onFocus={bring} onPointerDown={bring}>
      <Slot kind="words" name="Feel" chosen={says} isTooMuch={isTooMuch} onLetGo={first ? () => onChoose({ words: null, feel: null }) : null} onClose={() => onTry(null)}>
        {() => Panel && <Panel query={query} chosen={chosen} onTry={onTry} onChoose={onChoose} />}
      </Slot>
    </span>
  );
}
