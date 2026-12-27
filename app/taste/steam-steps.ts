import { type Imported, NO_STEAM, uniteSteam } from "../../core/taste/imported.ts";
import { sameImports } from "../../core/taste/imported-apart.ts";
import { type BrowserSteam, isStuck, shownSteam, type SteamChange } from "./imported.ts";
import { isSameLink, type OwnList, type Says } from "./list.ts";
import type { Kept, Link } from "./storage.ts";

export const newChange = (is: SteamChange["is"], games: Imported[]): SteamChange => ({ is, games, write: crypto.randomUUID() });

/** A refresh replaces the imported games only. */
export const importSteam = (list: OwnList, games: Imported[]) => become(list, ({ change }) => {
  // Games that the account never got aren't in its library, so a new one can't stand for them.
  const waiting = change && change.is !== "import" ? change.games : [];
  return newChange("import", uniteSteam(waiting, games));
});

/** Takes away exactly the library that somebody sees, or nothing. */
export const removeSteam = (list: OwnList) => list.press((now, { steam: { games: seen } }) => {
  const steam: BrowserSteam = now.steam ?? NO_STEAM;
  const shown = shownSteam(steam);
  if (!shown.length || !sameImports(shown, seen)) return null;
  const removal = { ...newChange("import", []), seen: allSeen(steam) };
  const games = uniteSteam(shown, steam.change && isStuck(steam.change) ? steam.change.games : []);
  const next = { ...now, steam: changed(steam, removal, now.link) };
  list.removed = now.link ? { link: now.link, write: removal.write, games } : undefined;
  return { next, says: now.link ? undefined : removedText(games, next) };
});

/** Once more, because somebody asks for it. After other changes it adds to what the account has now. */
export const retrySteam = (list: OwnList) => become(list, (steam) => {
  if (!steam.change?.problem) return null;
  const { problem, ...change } = steam.change;
  return problem === "changed" ? { ...change, is: "join" } : change;
});

/**
 * The account doesn't get them, and this browser doesn't keep them. Without an
 * answer the account may have them already. Then it goes back to what it had.
 */
export const dropSteam = (list: OwnList) => list.press((now) => {
  if (!now.steam?.change?.problem) return null;
  const { change, ...steam } = now.steam;
  const mayCount = change.problem === "offline" && change.games.length > 0;
  return { next: { ...now, steam: mayCount ? { ...steam, change: { ...newChange("import", steam.games), seen: allSeen(now.steam) } } : steam } };
});

/** What the account can have by now, whichever of the changes from here has counted. */
const allSeen = ({ games, change }: BrowserSteam): Imported[] =>
  [...new Map([...games, ...(change?.games ?? []), ...(change?.seen ?? [])].map((game) => [String(game), game])).values()];

/** Opinions and states stay in the form. */
const become = (list: OwnList, how: (steam: BrowserSteam) => SteamChange | null) => list.press((now) => {
  const steam: BrowserSteam = now.steam ?? NO_STEAM;
  const next = how(steam);
  return next && { next: { ...now, steam: changed(steam, next, now.link) } };
});

/** With an account it waits for an answer. Without one it counts at once, and nobody else knows the revision. */
const changed = (steam: BrowserSteam, change: SteamChange, link: Link | null): BrowserSteam =>
  link?.is === "in" ? { ...steam, change } : { ...steam, revision: steam.revision + 1, games: change.games, written: change.write };

export const removedText = (games: Imported[], counted: Kept): Says => ({ says: "Removed Steam games", back: backTo(games, counted) });

/**
 * Brings back what was there before something `counted`, while nothing has
 * changed since. Only the revision says so: another tab can have written an
 * answer of its own over ours, which knows nothing of the number of our change.
 */
export const backTo = (games: Imported[], { link, steam: counted }: Kept) => ({
  tooLate: "Too late, your Steam games have changed.",
  to: ({ link: now, steam }: Kept): BrowserSteam | null => steam && !steam.change && steam.revision === counted?.revision && isSameLink(link, now) ? changed(steam, newChange("undo", games), now) : null,
});
