import { NO_STEAM, readSteamList, type Imported, type SteamAnswer, type SteamList, type SteamQuestion } from "../../core/taste/imported.ts";
import { idsIn, isRecord, type TasteForm } from "../../core/taste/verdicts.ts";

/** An opinion or state hides the import. Undo can reveal the original hours. */
export function fromSteam(games: Imported[], form: TasteForm) {
  const known = idsIn(form);
  return games.filter(([id]) => !known.has(id));
}

export interface BrowserSteam extends SteamList {
  /** A local change waiting to be heard by this account. */
  pending?: string;
  written?: string;
}

export function keptSteam(raw: unknown, account: string | null): BrowserSteam {
  if (!isRecord(raw) || raw.of !== account) return NO_STEAM;
  const list = readSteamList(raw);
  if (!list) return NO_STEAM;
  if (account && typeof raw.pending === "string") return { ...list, pending: raw.pending };
  return typeof raw.written === "string" ? { ...list, written: raw.written } : list;
}

export function brought(here: BrowserSteam, games: Imported[], signedIn: boolean): BrowserSteam {
  const operation = crypto.randomUUID();
  return { games, revision: here.revision, ...(signedIn ? { pending: operation } : { written: operation }) };
}

/** A second change can have been made while the first was travelling. Only
 * build on our own answer. A newer removal elsewhere must win over old data. */
export function receivedSteam(here: BrowserSteam = NO_STEAM, there: SteamAnswer | undefined, sent: BrowserSteam): BrowserSteam {
  if (!there || there.revision < here.revision) return here;
  if (here.pending && here.pending !== sent.pending && sent.pending && there.written === sent.pending) return { ...here, revision: there.revision };
  if (here.revision === there.revision && !there.written && !sent.pending) return here;
  return there;
}

export const steamQuestion = ({ revision, pending, games }: BrowserSteam): SteamQuestion => pending ? { revision, games, write: pending } : { revision };
