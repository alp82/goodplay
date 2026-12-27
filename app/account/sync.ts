import { catalog } from "../taste/catalog.ts";
import { firstOf, hasChanges, type ListAnswer, type ListQuestion, MOST_AT_ONCE, NO_CHANGES } from "../../core/taste/changes.ts";
import { MOST_GAMES, MOST_TRAITS } from "../../core/taste/verdicts.ts";
import type { Imported, SteamList } from "../../core/taste/imported.ts";
import { type Link, type OwnList, STEAM_NOT_JOINED } from "../taste/list.ts";
import * as say from "../texts/step.ts";
import { ROOT } from "../../core/language.ts";

/** What the server says to a question, or null when it can't be reached or is too busy. */
export type Reply = ListAnswer | "signed out" | "another account" | null;
/** `isLast` says that the page may be gone before the answer comes. */
export type Ask = (question: ListQuestion, isLast: boolean) => Promise<Reply>;
type SteamAction = "import" | "remove" | "undo" | "join";
type Basis = { link: Link | null; steam: SteamList };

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
  /** A slow Remove or Undo belongs only to this visit in this tab. */
  #pressed: string | null = null;
  /** The server is of an older version, and would send the whole list each time for states that it doesn't know. */
  #isOlder = false;

  constructor(list: OwnList, ask: Ask) {
    [this.#list, this.#ask] = [list, ask];
  }

  /** One request, never queued or replayed. A guest writes only to this browser. */
  async steam(games: Imported[], how: SteamAction = "import", basis: Basis = this.#list.state): Promise<boolean> {
    const { link } = basis;
    if (link?.is !== "in" || (how !== "remove" && how !== "undo")) return this.#write(games, how, basis);
    const visit = link.visit ?? link.account;
    if (this.#pressed === visit) return false;
    this.#pressed = visit;
    try {
      return await this.#write(games, how, basis);
    } finally {
      if (this.#pressed === visit) this.#pressed = null;
    }
  }

  async #write(games: Imported[], how: SteamAction, { link, steam }: Basis): Promise<boolean> {
    const list = this.#list;
    if (link?.is === "joining" || !list.current(link, steam.revision)) return false;
    const { revision } = steam;
    const reply = link?.is === "in" ? await this.#ask({
      account: link.account, since: link.revision, changes: NO_CHANGES, now: Date.now(),
      steam: { revision, games, ...(how === "join" && { merge: true }) },
    }, false) : null;
    return list.turn(() => {
      if (!list.current(link, revision)) return false;
      let next: SteamList = { games, revision: revision + 1 };
      if (link?.is === "in") {
        if (typeof reply === "string") {
          this.#over(reply);
          void this.now();
          return false;
        }
        const answer = reply?.account === link.account ? reply.steam : undefined;
        if (!answer || answer.problem) {
          list.library(answer ?? list.state.steam, failure(how, answer?.problem));
          return false;
        }
        next = answer;
      }
      const back = () => this.steam(steam.games, "undo", { link, steam: next });
      const note = how === "remove" ? { says: say.removedSteam, back } : how === "undo" ? { says: say.takenBack, undone: true } : undefined;
      list.library(next, note);
      return true;
    });
  }

  #over(reply: "signed out" | "another account") {
    if (reply === "signed out") this.#list.end();
    else this.#list.swap();
  }

  /** Sends what is waiting and gets what is new. True when nothing is left to send. */
  now(isLast = false): Promise<boolean> {
    if (this.#running && !isLast) {
      this.#again = true;
      return this.#running;
    }
    // Only the tab that joins the list offers the guest games, after the ratings.
    // The ratings queue is free again before that request starts.
    let offer: (() => Promise<boolean>) | undefined;
    const running = this.#run(isLast, (games) => {
      const basis = this.#list.state;
      offer = () => this.steam(games, "join", basis);
    }).finally(() => {
      if (this.#running === running) this.#running = null;
    });
    this.#running = running;
    return running.then(async (done) => {
      if (offer) await offer();
      return done;
    });
  }

  async #run(isLast: boolean, joined: (games: Imported[]) => void): Promise<boolean> {
    for (let turn = 0; turn < MOST_TURNS; turn++) {
      this.#again = false;
      const { link, steam } = this.#list.state;
      if (!link || link.is === "ended") return true;
      const changes = link.is === "in" ? firstOf(link.waiting) : NO_CHANGES;
      // An older page took a newer list without its states. Then all of it comes once more.
      const since = link.is === "in" && (this.#isOlder || link.states === link.revision) ? link.revision : 0;
      const reply = await this.#ask({ account: link.is === "in" ? link.account : null, since, changes, steam: { revision: link.is === "in" ? steam.revision : 0 }, now: Date.now() }, isLast);
      const accepted = await this.#list.turn(() => {
        // No reply, including a refusal, belongs to a later sign-in.
        if (!this.#list.current(link)) return this.#again;
        if (reply === null) return false;
        if (typeof reply === "string") this.#over(reply);
        else {
          this.#isOlder = !reply.states;
          this.#list.receive(reply, link, changes);
          if (link.is === "joining" && steam.games.length) joined(steam.games);
        }
        return true;
      });
      if (!accepted) return false;
      if (!this.#again && !this.#waiting()) return true;
    }
    return false;
  }

  #waiting() {
    const { link } = this.#list.state;
    return link?.is === "joining" || (link?.is === "in" && hasChanges(this.#isOlder ? { ...link.waiting, states: [] } : link.waiting));
  }
}

function failure(how: SteamAction, problem?: string) {
  // The import button shows its own answer so it stays within reach.
  if (how === "import") return;
  if (how === "join") return STEAM_NOT_JOINED;
  const says = problem === "changed" ? say.steamChanged :
    how === "remove" ? say.notRemoved : say.notSaved;
  return { says, undone: true };
}

/** Asks in the body of a request, so that what somebody says stands in no address, no log and no history. */
export const askServer: Ask = async (question, isLast) => {
  try {
    const response = await fetch(`${ROOT}/account/list`, {
      method: "POST", headers: { "content-type": "application/json", "x-goodplay-catalog": catalog, ...(question.steam?.games && { "x-goodplay-library": "1" }) }, body: JSON.stringify(question), cache: "no-store", keepalive: isLast,
    });
    if (response.ok) return (await response.json()) as ListAnswer;
    return response.status === 401 ? "signed out" : response.status === 409 ? "another account" : null;
  } catch {
    return null;
  }
};
