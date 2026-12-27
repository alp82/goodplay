import type { ListState } from "./list.ts";
import type { Imported } from "../../core/taste/imported.ts";
import { idsIn, type TasteForm } from "../../core/taste/verdicts.ts";

/** An opinion or state hides the import. Undo can reveal the original hours. */
export function fromSteam(games: Imported[], form: TasteForm) {
  const known = idsIn(form);
  return games.filter(([id]) => !known.has(id));
}

/** A game can have a state, an opinion and hours from Steam. Count it once. */
export function gameCount({ form, steam }: ListState): number {
  const games = idsIn(form);
  for (const [id] of steam.games) games.add(id);
  return games.size;
}
