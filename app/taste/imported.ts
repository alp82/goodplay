import { combineSteam, NO_STEAM, readSteamList, type Imported, type SteamList, type SteamQuestion } from "../../core/taste/imported.ts";
import { idsIn, isRecord, type TasteForm } from "../../core/taste/verdicts.ts";

/** An opinion or state hides the import. Undo can reveal the original hours. */
export function fromSteam(games: Imported[], form: TasteForm) {
  const known = idsIn(form);
  return games.filter(([id]) => !known.has(id));
}

export interface BrowserSteam extends SteamList {
  /** A local change waiting to be heard by this account. */
  pending?: string;
}

export function keptSteam(raw: unknown, account: string | null): BrowserSteam {
  if (!isRecord(raw) || raw.of !== account) return NO_STEAM;
  const list = readSteamList(raw);
  if (!list) return NO_STEAM;
  return account && typeof raw.pending === "string" ? { ...list, pending: raw.pending } : list;
}

export function brought(here: BrowserSteam, games: Imported[], signedIn: boolean): BrowserSteam {
  return { games, revision: here.revision, ...(signedIn && { pending: crypto.randomUUID() }) };
}

export function movingSteam(here: BrowserSteam | undefined, there = NO_STEAM): BrowserSteam {
  if (!here?.games.length) return there;
  return brought(there, combineSteam(there.games, here.games), true);
}

/** A second change can have been made while the first was travelling. Only
 * build on our own answer. A newer removal elsewhere must win over old data. */
export function receivedSteam(here: BrowserSteam = NO_STEAM, there: SteamList | undefined, sent?: BrowserSteam): BrowserSteam {
  if (!there || there.revision < here.revision) return here;
  if (here.pending && here.pending !== sent?.pending && sent?.pending && there.revision === sent.revision + 1 &&
      JSON.stringify(there.games) === JSON.stringify(sent.games)) return { ...here, revision: there.revision };
  return there;
}

export const steamQuestion = ({ revision, pending, games }: BrowserSteam): SteamQuestion => pending ? { revision, games } : { revision };
