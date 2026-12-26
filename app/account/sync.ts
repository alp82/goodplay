import { received } from "./received.ts";
import { type BrowserSteam, type Problem, type SteamChange, toSend } from "../taste/imported.ts";
import { MOST_IMPORTED, type SteamQuestion } from "../../core/taste/imported.ts";
import { Follower } from "./news.ts";
import { catalog } from "../taste/catalog.ts";
import { type Changes, firstOf, hasChanges, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES } from "../../core/taste/changes.ts";
import { MOST_GAMES, MOST_TRAITS } from "../../core/taste/verdicts.ts";
import type { Link, OwnList } from "../taste/list.ts";
import { end, swap } from "./depart.ts";

/** What the server says to a question, or null when it can't be reached or is too busy. */
export type Reply = ListAnswer | "signed out" | "another account" | null;
/** `isLast` says that the page may be gone before the answer comes. */
export type Ask = (question: ListQuestion, isLast: boolean) => Promise<Reply>;

/** The longest list goes in so many parts. More questions in a row, and a few on top, mean that something is wrong, and not that somebody is quick. */
const MOST_TURNS = Math.ceil((2 * (2 * MOST_GAMES + MOST_TRAITS)) / MOST_AT_ONCE) + 8;

/**
 * Keeps the list of this browser and the one of the account the same. Only what
 * has changed is sent. While there is no connection it waits, in the browser's
 * storage, so that it isn't lost when the page is closed.
 */
export class Sync {
  readonly #list: OwnList;
  readonly #ask: Ask;
  readonly #follower: Follower;
  #running: Promise<boolean> | null = null;
  #again = false;
  /** The server is of an older version, and would send the whole list each time for states that it doesn't know. */
  #isOlder = false;

  constructor(list: OwnList, ask: Ask) {
    [this.#list, this.#ask, this.#follower] = [list, ask, new Follower(list)];
  }

  /** Sends what is waiting and gets what is new. True when nothing is left to send. */
  now(isLast = false): Promise<boolean> {
    if (this.#running && !isLast) {
      this.#again = true;
      return this.#running;
    }
    const running = this.#run(isLast).finally(() => {
      if (this.#running === running) this.#running = null;
    });
    return (this.#running = running);
  }

  async #run(isLast: boolean): Promise<boolean> {
    /** Each change to the games from Steam is sent once in a run, whatever becomes of it. */
    let tried: string | undefined;
    for (let turn = 0; turn < MOST_TURNS; turn++) {
      this.#again = false;
      const { link } = this.#list.state;
      if (!link || link.is === "ended") return true;
      // What somebody said goes first and by itself, so that nothing about Steam can hold it back.
      const change = this.#waiting() ? undefined : this.#change(link);
      const steam = change?.write === tried ? undefined : change;
      const changes = link.is === "in" ? firstOf(link.waiting) : NO_CHANGES;
      const reply = await this.#ask(this.#question(link, changes, steam), isLast);
      // No reply, including a refusal, belongs to a later sign-in.
      if (!this.#list.current(link)) {
        if (this.#again) continue;
        return false;
      }
      if (!this.#hear(reply, link, changes, steam)) {
        this.#miss(link, "offline");
        return false;
      }
      tried = steam?.write ?? tried;
      if (this.#again || this.#waiting()) continue;
      const next = this.#change(this.#list.state.link);
      if (!next || next.write === tried) return !next;
    }
    return false;
  }

  /** False when nobody has answered, or an older server that says nothing about Steam. */
  #hear(reply: Reply, link: Exclude<Link, { is: "ended" }>, changes: Changes, steam?: SteamChange): boolean {
    if (reply === null) return false;
    if (reply === "signed out") end(this.#list);
    else if (reply === "another account") swap(this.#list);
    else {
      this.#isOlder = !reply.states;
      this.#list.receive((now) => {
        const result = received(now, reply, link, changes, steam);
        if (result) this.#follower.heard(result);
        return result?.next;
      });
      return !steam || reply.steam !== undefined;
    }
    return true;
  }

  /** The change to the games from Steam that can be sent. More than the server takes never leaves the browser. */
  #change(link: Link | null): SteamChange | undefined {
    const change = link?.is === "in" ? toSend(this.#list.state.steam) : undefined;
    if (!link || !change || change.games.length <= MOST_IMPORTED) return change;
    this.#miss(link, "full");
  }

  /** The account didn't take them, or nobody answered. They stay in this browser. */
  #miss(link: Link, problem: Problem) {
    this.#list.receive((now) => {
      const change = now.steam && toSend(now.steam);
      if (!now.steam || !change || change.problem === problem || !this.#list.current(link)) return;
      const steam: BrowserSteam = { ...now.steam, change: { ...change, problem } };
      return { ...now, steam };
    });
  }

  #question(link: Exclude<Link, { is: "ended" }>, changes: Changes, change?: SteamChange): ListQuestion {
    const now = Date.now();
    if (link.is === "joining") return { account: null, since: 0, changes, steam: { revision: 0 }, now };
    // An older page took a newer list without its states. Then all of it comes once more.
    const since = this.#isOlder || link.states === link.revision ? link.revision : 0;
    return { account: link.account, since, changes, steam: steamQuestion(this.#list.state.steam.revision, change), now };
  }

  #waiting() {
    const { link } = this.#list.state;
    return link?.is === "joining" || (link?.is === "in" && hasChanges(this.#isOlder ? { ...link.waiting, states: [] } : link.waiting));
  }
}

const steamQuestion = (revision: number, change?: SteamChange): SteamQuestion =>
  change ? { revision, games: change.games, write: change.write, ...(change.is === "join" && { merge: true }) } : { revision };

/** Asks in the body of a request, so that what somebody says stands in no address, no log and no history. */
export const askServer: Ask = async (question, isLast) => {
  try {
    const response = await fetch("/account/list", {
      method: "POST", headers: { "content-type": "application/json", "x-goodplay-catalog": catalog, ...(question.steam?.games && { "x-goodplay-library": "1" }) }, body: JSON.stringify(question), cache: "no-store", keepalive: isLast,
    });
    if (response.ok) return (await response.json()) as ListAnswer;
    return response.status === 401 ? "signed out" : response.status === 409 ? "another account" : null;
  } catch {
    return null;
  }
};
