import { useCallback, useRef, useState } from "react";
import { type CatalogQuery, changed, writeCatalogQuery } from "../../core/catalog/query.ts";
import { askCatalog } from "../components/line/ask.ts";
import type { PlanetData } from "./stage";

type Tried = Pick<PlanetData, "found" | "first">;

/** So long somebody has to stay on a choice until the planet shows it, and away from all of them until it goes back. Whoever only passes over a panel moves nothing. */
const [STAYS, LEAVES] = [220, 160];
/** So many answers are kept for whoever goes to and fro. */
const KEPT = 40;
/** What was chosen stays for so long, until the page says the same. */
const COMES = 3_000;

/** What a choice would leave, for as long as somebody points at it. `path` is the address of what the page shows. */
export function useTried(query: CatalogQuery, path: string): { tried: Tried | null; onTry: (change: Partial<CatalogQuery> | null) => void; onChoose: () => void } {
  const [tried, setTried] = useState<{ answer: Tried; path: string } | null>(null);
  const waits = useRef<ReturnType<typeof setTimeout>>(undefined);
  const asked = useRef(new Map<string, Promise<Tried | null>>());
  const turn = useRef(0);
  /** Where somebody has chosen, and pointing changes nothing until the next page is there. */
  const chosenAt = useRef<string | null>(null);

  const onTry = useCallback((change: Partial<CatalogQuery> | null) => {
    if (chosenAt.current === path) return;
    clearTimeout(waits.current);
    const own = (turn.current += 1);
    waits.current = setTimeout(() => {
      if (!change) return setTried(null);
      const address = `/games/found?${writeCatalogQuery(changed(query, change))}`;
      const known = asked.current;
      if (known.size > KEPT) known.clear();
      const answers = known.get(address) ?? askCatalog<Tried | null>(address).catch(() => null);
      known.set(address, answers);
      void answers.then((answer) => {
        if (!answer) known.delete(address);
        else if (turn.current === own) setTried({ answer, path });
      });
    }, change ? STAYS : LEAVES);
  }, [query, path]);
  const onChoose = useCallback(() => {
    clearTimeout(waits.current);
    turn.current += 1;
    chosenAt.current = path;
    // It may be what the page says already, and then nothing comes.
    waits.current = setTimeout(() => (chosenAt.current = null), COMES);
  }, [path]);
  return { tried: tried?.path === path ? tried.answer : null, onTry, onChoose };
}
