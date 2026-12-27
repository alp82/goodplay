import { type Changes, firstOf, hasChanges, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES } from "../../core/taste/changes.ts";
import { MOST_GAMES, MOST_TRAITS } from "../../core/taste/verdicts.ts";
import { catalog } from "../taste/catalog.ts";
import type { SteamChange } from "../taste/imported.ts";
import type { Link, OwnList } from "../taste/list.ts";
import { received } from "./received.ts";
import type { Seldom } from "./seldom.ts";

/** Somebody whose list is still here. */
type Asking = Exclude<Link, { is: "ended" }>;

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
  #seldom: Seldom | undefined;
  #loading: Promise<Seldom | undefined> | undefined;

  constructor(list: OwnList, ask: Ask) {
    [this.#list, this.#ask] = [list, ask];
  }

  /**
   * Sends what is waiting and gets what is new. True when nothing is left to
   * send. The games from Steam come after that, and their part may still have
   * to load. Whatever is said meanwhile doesn't wait for it.
   */
  async now(isLast = false): Promise<boolean> {
    const isDone = await this.#turns(isLast);
    const { link, steam } = this.#list.state;
    if (isLast || this.#seldom || link?.is !== "in" || !steam.change) return isDone;
    return (await this.#load()) ? this.#turns(false) : false;
  }

  /** What only few need. When it can't be had, everything stays as it is, and the next look tries it again. */
  #load = () => (this.#loading ??= import("./seldom.ts").then((module) => (this.#seldom = new module.Seldom(this.#list)), () => {
    this.#loading = undefined;
    return undefined;
  }));

  #turns(isLast: boolean): Promise<boolean> {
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
      const next = this.#steam(link);
      const steam = next?.write === tried ? undefined : next;
      const isHeard = await this.#exchange(link, isLast, steam);
      if (isHeard === null && this.#again) continue;
      if (!isHeard) return false;
      tried = steam?.write ?? tried;
      if (this.#again || this.#waiting()) continue;
      const rest = this.#steam(this.#list.state.link);
      if (!rest || rest.write === tried) return !rest;
    }
    return false;
  }

  /** One question and its answer. Null when the answer belongs to an earlier sign-in, also when it is a refusal. */
  async #exchange(link: Asking, isLast: boolean, steam?: SteamChange): Promise<boolean | null> {
    // The answer needs it, and both can come at the same time.
    if (link.is === "joining") void this.#load();
    const changes = link.is === "in" ? firstOf(link.waiting) : NO_CHANGES;
    const reply = await this.#ask(this.#question(link, changes, steam), isLast);
    const isSeldom = typeof reply === "string" || (reply && link.is === "joining");
    const canHear = !isSeldom || (await this.#load());
    if (!this.#list.current(link)) return null;
    if (canHear && this.#hear(reply, link, changes, steam)) return true;
    this.#seldom?.miss(link, "offline");
    return false;
  }

  /** The change to the games from Steam that goes next. What somebody said goes first and by itself, so that nothing about Steam can hold it back. */
  #steam(link: Link | null): SteamChange | undefined {
    return link && !this.#waiting() ? this.#seldom?.change(link) : undefined;
  }

  /** False when nobody has answered, or an older server that says nothing about Steam. */
  #hear(reply: Reply, link: Asking, changes: Changes, sent?: SteamChange): boolean {
    const seldom = this.#seldom;
    if (reply === null) return false;
    if (typeof reply === "string") seldom?.over(reply);
    else {
      this.#isOlder = !reply.states;
      this.#list.receive((now) => (link.is === "joining" ? seldom?.joins(now, reply) : received(now, reply, link, changes, sent && reply.steam && seldom?.answered(now, reply.steam, sent))));
      return !sent || reply.steam !== undefined;
    }
    return true;
  }

  #question(link: Asking, changes: Changes, change?: SteamChange): ListQuestion {
    const now = Date.now();
    if (link.is === "joining") return { account: null, since: 0, changes, steam: { revision: 0 }, now };
    // An older page took a newer list without its states. Then all of it comes once more.
    const since = this.#isOlder || link.states === link.revision ? link.revision : 0;
    const { revision } = this.#list.state.steam;
    return { account: link.account, since, changes, steam: (change && this.#seldom?.question(revision, change)) ?? { revision }, now };
  }

  #waiting() {
    const { link } = this.#list.state;
    return link?.is === "joining" || (link?.is === "in" && hasChanges(this.#isOlder ? { ...link.waiting, states: [] } : link.waiting));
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
