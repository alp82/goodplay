import { hasChanges, type ListAnswer, type Taken } from "../../core/taste/changes.ts";
import { importsBeyond } from "../../core/taste/imported-apart.ts";
import { type Imported, MOST_IMPORTED, NO_STEAM, type SteamAnswer, type SteamList, type SteamQuestion } from "../../core/taste/imported.ts";
import { type BrowserSteam, type Problem, type SteamChange, toSend } from "../taste/imported.ts";
import { isSameLink, type Link, type ListState, type News, type OwnList } from "../taste/list.ts";
import { backTo, removedText } from "../taste/steam-steps.ts";
import type { Kept } from "../taste/storage.ts";
import { end, swap } from "./depart.ts";
import { type Joined, joinedText, move, SEE_WHY, stillHolds } from "./joined.ts";

const REASONS: Record<Problem, string> = {
  offline: " yet, because there was no answer",
  off: ", because imports are off right now",
  full: ", because there would be too many",
  changed: ", because your account has changed since",
};
/** What the account doesn't have, or still has, and why. */
export function waitsText(known: Imported[], change: SteamChange) {
  // Going back to what was there leaves nothing to decide.
  if (!change.problem || (change.seen && change.games.length)) return "";
  return `${whatWaits(known, change)}${REASONS[change.problem]}.`;
}

function whatWaits(known: Imported[], { is, games }: SteamChange) {
  if (is === "undo") return "That isn’t undone";
  if (!games.length) return "Your Steam games aren’t removed";
  const ids = new Set(known.map(([id]) => id));
  // Older hours of some of them are there, and stand right below.
  if (games.some(([id]) => ids.has(id))) return "Your Steam games aren’t updated";
  return `${games.length.toLocaleString("en")} Steam ${games.length === 1 ? "game isn’t" : "games aren’t"} in your account`;
}

/** With another revision it is another question, and that has another key. */
export type Sendable = SteamChange & { key: string; question: SteamQuestion };

interface Joining extends Joined {
  write: string | undefined;
  /** The account's games from Steam before, as this browser knew them at `revision`. */
  before: SteamList;
  /** The same in the words of the server, after others had changed them. */
  previous?: Imported[];
}

/**
 * What a list needs only seldom: it joins an account, somebody's time is over,
 * or something about their games from Steam waits. So it loads when that
 * happens, and nobody else carries it. What somebody says about games never
 * waits for it: `sync.ts` sends that alone. Each tab says what became of the
 * things that were pressed there, whichever tab sent them.
 */
export class Seldom {
  readonly #list: OwnList;
  /** What this tab has moved into an account, until all of it has been confirmed. */
  #joined: Joining | undefined;
  /** The change that brings something back, until it has counted. */
  #restoring: string | undefined;

  constructor(list: OwnList) {
    this.#list = list;
    list.news = (next, before, isPressed) => (isPressed ? this.#pressed(next) : null) ?? this.#read(next, before);
    // What was pressed before this had come.
    list.receive((now) => void this.#begin(now));
  }

  /** The list of this browser joins the account that has answered. */
  joins(now: Kept, answer: ListAnswer): Kept | undefined {
    if (now.link?.is !== "joining") return;
    const { next, joined } = move(now, now.link, answer);
    this.#follow(joined, next);
    return next;
  }

  /** The account isn't the one that is signed in here any more. */
  over = (why: "signed out" | "another account") => (why === "signed out" ? end : swap)(this.#list);

  #follow(joined: Joined, { steam = NO_STEAM }: Kept) {
    const { change }: BrowserSteam = steam;
    this.#joined = { ...joined, write: change?.write, before: steam };
  }

  /** The change that can be sent. More than the server takes never leaves the browser. */
  change(link: Link): Sendable | undefined {
    if (link.is !== "in") return;
    const { steam } = this.#list.state;
    const change = toSend(steam);
    if (!change) return;
    const { is, write, games } = change;
    const { revision } = steam;
    if (games.length <= MOST_IMPORTED) return { ...change, key: `${write} ${revision}`, question: { revision, games, write, ...(is === "join" && { merge: true }) } };
    this.miss(link, "full");
  }

  /** The account didn't take them, or nobody answered. They stay in this browser. */
  miss(link: Link, problem: Problem) {
    this.#list.receive((now) => {
      const change = now.steam && toSend(now.steam);
      if (!now.steam || !change || change.problem === problem || !this.#list.current(link)) return;
      const steam: BrowserSteam = { ...now.steam, change: { ...change, problem } };
      return { ...now, steam };
    });
  }

  /** What the account says to a change. Something else can have been pressed here while the question was travelling. */
  answered({ steam: here = NO_STEAM }: Kept, there: SteamAnswer, sent: SteamChange): BrowserSteam {
    if (there.revision < here.revision) return here;
    if (there.written === sent.write) return this.#confirmed(here, there, sent);
    const { change }: BrowserSteam = here;
    // Another tab can have heard already that this very change counted.
    if (change ? change.write !== sent.write : there.revision === here.revision) return here;
    const account = { revision: there.revision, games: there.games };
    if (!change) return account;
    if (change.seen) return there.problem !== "off" && stillHolds(change.seen, there.games) ? { ...account, change } : account;
    return { ...account, change: { ...change, problem: there.problem ?? "changed" } };
  }

  #confirmed(here: BrowserSteam, { revision, games, previous }: SteamAnswer, { write }: SteamChange): BrowserSteam {
    const { change } = here;
    if (change && change.write !== write) return { revision, games, written: write, change };
    // After a lost answer the list from before is still the one that is known here.
    const before = previous ?? (change && revision <= here.revision + 1 ? here.games : undefined);
    if (before && this.#joined?.write === write) this.#joined.previous = before;
    return { revision, games, written: write };
  }

  #pressed(next: Kept): News | null {
    const joined = this.#joined;
    if (this.#begin(next)) return null;
    this.#joined = undefined;
    // Nothing of a guest's games is left to add. What came with them can still be taken back from the keyboard.
    return joined && !joined.hadNone && hasStep(joined.words) ? { words: joined.words } : null;
  }

  /** Follows a change from here on. True when it adds games. */
  #begin(next: Kept): boolean {
    const { change }: BrowserSteam = next.steam ?? NO_STEAM;
    this.#restoring = change?.is === "undo" ? change.write : undefined;
    if (change?.is !== "join" || !next.link) return false;
    this.#follow({ hadNone: false, words: NO_WORDS, ...this.#joined, link: next.link }, next);
    return true;
  }

  #read(next: Kept, before: ListState): News | null {
    const { change, written }: BrowserSteam = next.steam ?? NO_STEAM;
    const { removed } = this.#list;
    if (removed && written === removed.write && !change) {
      this.#list.removed = undefined;
      if (isSameLink(removed.link, next.link)) return { says: removedText(removed.games, next) };
    }
    const joined = this.#joinedNews(next);
    if (joined) return joined;
    const waits = change && change.problem !== before.steam.change?.problem && waitsText(next.steam?.games ?? [], change);
    if (waits) return { says: { says: waits, undone: true, goesOn: SEE_WHY } };
    if (written === undefined || written !== this.#restoring) return null;
    this.#restoring = undefined;
    return { says: { says: "Taken back", undone: true } };
  }

  /** One note about everything that came along, and one Undo. It waits until the account has said what it takes. */
  #joinedNews(next: Kept): News | null {
    const { link, steam = NO_STEAM } = next;
    const joined = this.#joined;
    const { change }: BrowserSteam = steam;
    if (!joined || link?.is !== "in" || hasChanges(link.waiting) || (change && !change.problem)) return null;
    this.#joined = undefined;
    if (!isSameLink(joined.link, link)) return null;
    const { added, previous } = gained(joined, steam);
    const says = joinedText(joined, added, change && whatWaits(steam.games, change));
    // Games from Steam that come later are said then.
    if (change) this.#joined = says ? { ...joined, hadNone: false, words: NO_WORDS } : joined;
    if (!says || says.undone) return says && { says };
    const words = hasStep(joined.words) ? joined.words : undefined;
    // Without knowing exactly what was there nothing can be put back.
    const back = previous ? { back: backTo(previous, next), hasWord: words !== undefined } : { undone: added.length > 0 };
    return { says: { ...says, ...back }, ...(words && { words }) };
  }
}

const NO_WORDS: Taken = { games: [], states: [], traits: [] };
const hasStep = ({ games, states, traits }: Taken) => games.length + states.length + traits.length > 0;

/** Which games from Steam the account has got from this browser, and what Undo puts back. */
function gained({ write, before, previous }: Joining, { games, revision, written }: BrowserSteam): { added: Imported[]; previous?: Imported[] } {
  if (written === undefined || written !== write) return { added: [] };
  const known = previous ?? (revision <= before.revision + 1 ? before.games : undefined);
  return { added: importsBeyond(known ?? before.games, games), ...(known && { previous: known }) };
}
