import { received } from "./received.ts";
import { steamQuestion } from "../taste/imported.ts";
import { catalog } from "../taste/catalog.ts";
import { firstOf, hasChanges, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES } from "../../core/taste/changes.ts";
import { MOST_GAMES, MOST_TRAITS } from "../../core/taste/verdicts.ts";
import type { OwnList } from "../taste/list.ts";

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
      const { link, steam } = this.#list.state;
      if (!link || link.is === "ended") return true;
      const changes = link.is === "in" ? firstOf(link.waiting) : NO_CHANGES;
      // An older page took a newer list without its states. Then all of it comes once more.
      const since = link.is === "in" && (this.#isOlder || link.states === link.revision) ? link.revision : 0;
      const reply = await this.#ask({ account: link.is === "in" ? link.account : null, since, changes, steam: link.is === "in" ? steamQuestion(steam) : { revision: 0 }, now: Date.now() }, isLast);
      // No reply, including a refusal, belongs to a later sign-in.
      if (!this.#list.current(link)) {
        if (this.#again) continue;
        return false;
      }
      if (reply === null) return false;
      if (reply === "signed out") this.#list.end();
      else if (reply === "another account") this.#list.swap();
      else {
        this.#isOlder = !reply.states;
        this.#list.receive((now) => received(now, reply, link, changes, steam));
        if (steam.pending && !reply.steam) return false;
      }
      if (!this.#again && !this.#waiting()) return true;
    }
    return false;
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
