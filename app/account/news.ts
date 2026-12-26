import { hasChanges, type Taken } from "../../core/taste/changes.ts";
import { type Imported, importsBeyond, NO_STEAM, type SteamList } from "../../core/taste/imported.ts";
import type { BrowserSteam } from "../taste/imported.ts";
import type { Link, ListState, News, OwnList } from "../taste/list.ts";
import type { Kept } from "../taste/storage.ts";
import type { Received } from "./received.ts";
import { type Joined, joinedText, waitsText } from "./steam-words.ts";

interface Joining extends Joined {
  link: Link | null;
  write: string | undefined;
  /** The account's games from Steam before, as this browser knew them at `revision`. */
  before: SteamList;
  /** The same in the words of the server, after others had changed them. */
  previous?: Imported[];
}

/**
 * What has become of a list that joined an account, and of changes to its games
 * from Steam. Each tab says what was pressed there, whichever tab sent it. Only
 * somebody with an account needs this, so it loads with the rest of `sync.ts`.
 */
export class Follower {
  /** What this tab has moved into an account, until all of it has been confirmed. */
  #joined: Joining | undefined;
  /** The change that brings something back, until it has counted. */
  #restoring: string | undefined;

  constructor(list: OwnList) {
    list.news = (next, before, isPressed) => (isPressed ? this.#pressed(next) : null) ?? this.#read(next, before);
  }

  /** The account has answered. What it says about a join is for the note that comes later. */
  heard({ next: { link, steam = NO_STEAM }, joined, previous }: Received) {
    const { change, written }: BrowserSteam = steam;
    if (joined) this.#joined = { ...joined, link, write: change?.write, before: steam };
    else if (this.#joined && previous && written === this.#joined.write) this.#joined.previous = previous;
  }

  #pressed({ link, steam = NO_STEAM }: Kept): News | null {
    const { change }: BrowserSteam = steam;
    const joined = this.#joined;
    this.#restoring = change?.is === "undo" ? change.write : undefined;
    if (change?.is === "join") {
      this.#joined = { hadNone: false, words: NO_WORDS, ...joined, link, write: change.write, before: steam };
      return null;
    }
    this.#joined = undefined;
    // Nothing of a guest's games is left to add. What came with them can still be taken back from the keyboard.
    return joined && !joined.hadNone && hasStep(joined.words) ? { words: joined.words } : null;
  }

  #read(next: Kept, before: ListState): News | null {
    const { change, written }: BrowserSteam = next.steam ?? NO_STEAM;
    const joined = this.#joinedNews(next);
    if (joined) return joined;
    if (change?.problem && change.problem !== before.steam.change?.problem) return { says: { says: waitsText(change), undone: true, toSteam: true } };
    if (written === undefined || written !== this.#restoring) return null;
    this.#restoring = undefined;
    return { says: { says: "Taken back", undone: true } };
  }

  /** One note about everything that came along, and one Undo. It waits until the account has said what it takes. */
  #joinedNews({ link, steam = NO_STEAM }: Kept): News | null {
    const joined = this.#joined;
    const { change }: BrowserSteam = steam;
    if (!joined || link?.is !== "in" || hasChanges(link.waiting) || (change && !change.problem)) return null;
    this.#joined = undefined;
    if (!isSameVisit(joined.link, link)) return null;
    const { added, previous } = gained(joined, steam);
    const says = joinedText(joined, added, change?.games.length ?? 0);
    // Games from Steam that come later are said then.
    if (change) this.#joined = says ? { ...joined, hadNone: false, words: NO_WORDS } : joined;
    if (!says || says.undone) return says && { says };
    const { words } = joined;
    // Without knowing exactly what was there nothing can be put back.
    return { says: added.length && !previous ? { ...says, undone: true } : says, ...(hasStep(words) && { words }), ...(previous && { previous }) };
  }
}

const NO_WORDS: Taken = { games: [], states: [], traits: [] };
const hasStep = ({ games, states, traits }: Taken) => games.length + states.length + traits.length > 0;
const isSameVisit = (one: Link | null, other: Link) => one?.is === "in" && other.is === "in" && one.account === other.account && one.visit === other.visit;

/** Which games from Steam the account has got from this browser, and what Undo puts back. */
function gained({ write, before, previous }: Joining, { games, revision, written }: BrowserSteam): { added: Imported[]; previous?: NonNullable<News["previous"]> } {
  if (written === undefined || written !== write) return { added: [] };
  const known = previous ?? (revision <= before.revision + 1 ? before.games : undefined);
  return { added: importsBeyond(known ?? before.games, games), ...(known && { previous: { write, games: known } }) };
}
