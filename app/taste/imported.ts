import { MOST_IMPORTED, NO_STEAM, readSteamList, type Imported, type SteamList, type SteamProblem, uniteSteam } from "../../core/taste/imported.ts";
import { idsIn, isOneOf, isRecord, type TasteForm } from "../../core/taste/verdicts.ts";

/** An opinion or state hides the import. Undo can reveal the original hours. */
export function fromSteam(games: Imported[], form: TasteForm) {
  const known = idsIn(form);
  return games.filter(([id]) => !known.has(id));
}

/** `offline` means that no answer came, so it is tried again. The others wait until somebody decides. */
const PROBLEMS = ["offline", "off", "full", "changed"] as const satisfies readonly (SteamProblem | "offline")[];
export type Problem = (typeof PROBLEMS)[number];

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
export const newChange = (is: SteamChange["is"], games: Imported[]): SteamChange => ({ is, games, write: crypto.randomUUID() });

/** What the pages show. Something refused doesn't pretend to be in the account, and Undo shows nothing before it has worked. */
export function shownSteam({ games, change }: BrowserSteam): Imported[] {
  if (!change || change.is === "undo" || isStuck(change)) return games;
  return change.is === "join" ? uniteSteam(games, change.games) : change.games;
}

export function keptSteam(raw: unknown, account: string | null): BrowserSteam {
  if (!isRecord(raw) || raw.of !== account) return NO_STEAM;
  const list = readSteamList(raw);
  if (!list) return NO_STEAM;
  const change = account ? readChange(raw.change) : undefined;
  const left = readLeft(raw.left);
  return { ...list, ...(typeof raw.written === "string" && { written: raw.written }), ...(change && { change }), ...(left && { left }) };
}

function readChange(raw: unknown): SteamChange | undefined {
  if (!isRecord(raw) || !isOneOf(["join", "import", "undo"] as const, raw.is) || typeof raw.write !== "string") return;
  // Two libraries can wait together. The server's limit is asked before they are sent.
  const list = readSteamList({ ...raw, revision: 0 }, 4 * MOST_IMPORTED);
  return list ? { is: raw.is, write: raw.write, games: list.games, ...(isOneOf(PROBLEMS, raw.problem) && { problem: raw.problem }) } : undefined;
}

function readLeft(raw: unknown): SteamLeft | undefined {
  if (!isRecord(raw) || typeof raw.account !== "string" || !Number.isInteger(raw.revision)) return;
  const change = readChange(raw.change);
  return change && { account: raw.account, revision: raw.revision as number, change };
}
