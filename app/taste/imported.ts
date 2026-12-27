import { MOST_IMPORTED, NO_STEAM, readSteamList, type Imported, type SteamList, type SteamProblem, uniteSteam } from "../../core/taste/imported.ts";
import { idsIn, isRecord, type TasteForm } from "../../core/taste/verdicts.ts";

/** An opinion or state hides the import. Undo can reveal the original hours. */
export function fromSteam(games: Imported[], form: TasteForm) {
  const known = idsIn(form);
  return games.filter(([id]) => !known.has(id));
}

/** `offline` means that no answer came, so it is tried again. The others wait until somebody decides. */
export type Problem = SteamProblem | "offline";

/** What the account hasn't confirmed yet. It stands beside the account's own games and never replaces them here. */
export interface SteamChange {
  /** `join` adds a guest's games, `import` replaces all, with none for a removal, and `undo` brings back what was removed. */
  is: "join" | "import" | "undo";
  write: string;
  games: Imported[];
  problem?: Problem;
}
export interface BrowserSteam extends SteamList {
  /** The last change that counted. Undo belongs to this one alone. */
  written?: string;
  change?: SteamChange;
  /** Left by somebody whose session ended. It waits for the same account, as their opinions do. */
  left?: SteamLeft;
}
export interface SteamLeft {
  account: string;
  revision: number;
  change: SteamChange;
}

export const isStuck = (change: SteamChange | undefined) => change?.problem !== undefined && change.problem !== "offline";
export const toSend = ({ change }: BrowserSteam) => (isStuck(change) ? undefined : change);

/** What the pages show. Something refused doesn't pretend to be in the account, and Undo shows nothing before it has worked. */
export function shownSteam({ games, change }: BrowserSteam): Imported[] {
  if (!change || change.is === "undo" || isStuck(change)) return games;
  return change.is === "join" ? uniteSteam(games, change.games) : change.games;
}

/** This browser wrote it, so only the lists are looked at closely. A guest has nothing that waits for an answer. */
export function keptSteam(raw: unknown, account: string | null): BrowserSteam {
  const list = isRecord(raw) && raw.of === account ? readSteamList(raw) : null;
  if (!list) return NO_STEAM;
  const { written, change, left } = raw as Partial<BrowserSteam>;
  return { ...list, ...(written && { written }), ...(account && isWhole(change) && { change }), ...(left && isWhole(left.change) && { left }) };
}

/** Two libraries can wait together. The server's limit is asked before they are sent. */
const isWhole = (change: SteamChange | undefined): change is SteamChange => readSteamList({ ...change, revision: 0 }, 4 * MOST_IMPORTED) !== null;
