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
  /**
   * Somebody decided what the account keeps, while a change could have counted
   * without an answer. This is all that could be there by then. The decision
   * holds as long as the account has nothing else, see `isSeen`.
   */
  seen?: Imported[];
  problem?: Problem;
}
export interface BrowserSteam extends SteamList {
  /** The last change that counted. Undo belongs to this one alone. */
  written?: string;
  change?: SteamChange;
  /** Left by somebody who isn't signed in here any more. It waits unseen for the same account, as their opinions do, but not for ever. */
  left?: SteamLeft;
}
export interface SteamLeft {
  account: string;
  /** When they left. */
  at: number;
  revision: number;
  change: SteamChange;
}

/** Nobody sees what waits here, so it goes after 30 days. The privacy page promises that. */
const WAITS = 30 * 24 * 60 * 60 * 1000;
export const isOver = ({ at = 0 }: { at?: unknown }) => !(Number(at) > Date.now() - WAITS);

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
  return { ...list, ...(written && { written }), ...(account && isWhole(change) && { change }), ...(left && !isOver(left) && isWhole(left.change) && { left }) };
}

/** Two libraries can wait together. The server's limit is asked before they are sent. */
const isWhole = (change: SteamChange | undefined): change is SteamChange => readSteamList({ ...change, revision: 0 }, 4 * MOST_IMPORTED) !== null;
