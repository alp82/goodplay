import { received } from "./received.ts";
import { type BrowserSteam, steamQuestion } from "../taste/imported.ts";
import { catalog } from "../taste/catalog.ts";
import { firstOf, hasChanges, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES } from "../../core/taste/changes.ts";
import { MOST_GAMES, MOST_TRAITS } from "../../core/taste/verdicts.ts";
import type { Link, OwnList } from "../taste/list.ts";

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
  #running: Promise<boolean> | null = null;
  #again = false;
  /** The server is of an older version, and would send the whole list each time for states that it doesn't know. */
  #isOlder = false;

  constructor(list: OwnList, ask: Ask) {
    [this.#list, this.#ask] = [list, ask];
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
    for (let turn = 0; turn < MOST_TURNS; turn++) {
      this.#again = false;
      const { link } = this.#list.state;
      if (!link || link.is === "ended") return true;
      const steam = this.#list.toSend();
      if (!steam || !this.#list.current(link)) return false;
      const question = this.#question(link, steam);
      const reply = await this.#ask(question, isLast);
      // No reply, including a refusal, belongs to a later sign-in.
      if (!this.#list.current(link)) {
        if (this.#again) continue;
        return false;
      }
      if (reply === null) return false;
      if (reply === "signed out") this.#list.end();
      else if (reply === "another account" || changedAccount(link, reply.account)) this.#list.swap();
      else {
        this.#isOlder = !reply.states;
        const moving = link.is === "joining" && steam.games.length > 0;
        if (!answered(question, reply)) return false;
        this.#list.receive((now) => received(now, reply, link, question.changes, steam));
        if (reply.steam?.problem || (moving && !reply.steam)) return false;
      }
      if (!this.#again && !this.#waiting()) return true;
    }
    return false;
  }

  #question(link: Exclude<Link, { is: "ended" }>, steam: BrowserSteam): ListQuestion {
    const now = Date.now();
    if (link.is === "joining") {
      const t = link.target;
      if (t?.revision !== undefined && steam.games.length) return {
        account: t.account, since: 0, changes: NO_CHANGES, now,
        steam: { revision: t.revision, write: t.write, merge: true, games: steam.games },
      };
      return { account: null, since: 0, changes: NO_CHANGES, steam: { revision: 0 }, now };
    }
    const since = this.#isOlder || link.states === link.revision ? link.revision : 0;
    return { account: link.account, since, changes: firstOf(link.waiting), steam: steamQuestion(steam), now };
  }

  #waiting() {
    const { link, steam } = this.#list.state;
    return link?.is === "joining" || (link?.is === "in" && (steam.pending || hasChanges(this.#isOlder ? { ...link.waiting, states: [] } : link.waiting)));
  }
}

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

const changedAccount = (link: Link, account: string) => link.is === "joining" && link.target && account !== link.target.account;

/** A server without support cannot acknowledge a guest union. A newer
 * empty row is an intervening removal and must be adopted instead. */
function answered({ steam: sent }: ListQuestion, { steam }: ListAnswer) {
  if (!sent?.games) return true;
  if (!steam) return false;
  return !sent.merge || steam.problem || (steam.written === sent.write && steam.previous !== undefined) ||
    (!steam.games.length && steam.revision > sent.revision);
}
