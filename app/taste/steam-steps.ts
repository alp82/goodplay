import { type Imported, sameImports, uniteSteam } from "../../core/taste/imported.ts";
import { isStuck, newChange, shownSteam } from "./imported.ts";
import type { OwnList } from "./list.ts";

/** A refresh replaces the imported games only. */
export const importSteam = (list: OwnList, games: Imported[]) => list.changeSteam(({ change }) => {
  // Games that the account never got aren't in its library, so a new one can't stand for them.
  const waiting = change && change.is !== "import" ? change.games : [];
  return { change: newChange("import", uniteSteam(waiting, games)) };
});

/** Takes away exactly the library that somebody sees, or nothing. */
export const removeSteam = (list: OwnList) => list.changeSteam((steam, seen) => {
  const shown = shownSteam(steam);
  if (!shown.length || !sameImports(shown, seen)) return null;
  const refused = steam.change && isStuck(steam.change) ? steam.change.games : [];
  return { change: newChange("import", []), replaces: uniteSteam(shown, refused) };
});

/** Once more, because somebody asks for it. After other changes it adds to what the account has now. */
export const retrySteam = (list: OwnList) => list.changeSteam((steam) => {
  if (!steam.change?.problem) return null;
  const { problem, ...change } = steam.change;
  return { change: problem === "changed" ? { ...change, is: "join" } : change };
});

/** The account doesn't get them, and this browser doesn't keep them. */
export const dropSteam = (list: OwnList) => list.changeSteam(({ change }) => (change?.problem ? {} : null));
