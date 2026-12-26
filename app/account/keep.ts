import { useEffect, useState, useSyncExternalStore } from "react";
import { hasChanges } from "../../core/taste/changes.ts";
import { idsIn } from "../../core/taste/verdicts.ts";
import type { Link } from "../taste/list.ts";
import { followList, ownList } from "../taste/store.ts";
import type { Sync } from "./sync.ts";

/** How often an open page looks whether another device has changed something. */
const LOOKS_EVERY = 20_000;

/** Only somebody with an account needs the part that talks to it. */
let sync: Sync | undefined;
export async function syncNow(last = false): Promise<boolean> {
  const { link } = ownList.state;
  if (!link || link.is === "ended") return true;
  if (!sync) {
    try {
      const { Sync, askServer } = await import("./sync.ts");
      sync ??= new Sync(ownList, askServer);
    } catch {
      return false;
    }
  }
  return sync.now(last);
}

/** From then on the browser knows better than the page that the server sent whether somebody is signed in. */
let started: { signedIn: boolean } | undefined;

/**
 * Keeps the list the same on all devices, for as long as the page is open.
 * `page` is the answer that says whether somebody is signed in. A new one means
 * that they may have come or gone.
 */
export function useSync(page: { signedIn: boolean } | undefined) {
  useEffect(() => {
    if (!page) return;
    started = page;
    if (page.signedIn) ownList.join();
    void syncNow();
  }, [page]);
  useEffect(() => {
    let sent = ownList.state;
    let restoring = ownList.restoring;
    const changed = () => {
      const { link } = ownList.state;
      const { pending } = ownList.state.steam;
      if (link?.is === "in" && ((ownList.restoring && restoring !== ownList.restoring) || (link !== sent.link && hasChanges(link.waiting)) || (pending && pending !== sent.steam.pending))) void syncNow();
      sent = ownList.state;
      restoring = ownList.restoring;
    };
    const look = () => {
      if (document.visibilityState !== "visible") return;
      // A suspended tab may have missed the storage event.
      if (!ownList.current(ownList.state.link)) ownList.reread(null);
      void syncNow();
    };
    // A phone may never come back to a page that it hides.
    const hide = () => {
      const { link } = ownList.state;
      if (document.visibilityState === "hidden" && link?.is === "in" && (hasChanges(link.waiting) || ownList.state.steam.pending)) void syncNow(true);
    };
    const stop = followList(changed);
    const timer = setInterval(look, LOOKS_EVERY);
    addEventListener("online", look);
    addEventListener("focus", look);
    addEventListener("pageshow", look);
    document.addEventListener("visibilitychange", look);
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      clearInterval(timer);
      removeEventListener("online", look);
      removeEventListener("focus", look);
      removeEventListener("pageshow", look);
      document.removeEventListener("visibilitychange", look);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
}

/** How long somebody waits for their list before the page goes on without it. */
const PATIENCE = 5000;

/** Somebody has just signed in here, and their list isn't here yet. A page for them would believe that they have said nothing. */
export function useIsArriving(page: { signedIn: boolean } | undefined, waitForOwner: boolean): boolean {
  const isEmpty = useSyncExternalStore(followList, () => idsIn(ownList.state.form).size === 0, () => true);
  const is = useSyncExternalStore(followList, linkNow, () => undefined);
  const [isOver, setIsOver] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsOver(true), PATIENCE);
    return () => clearTimeout(timer);
  }, []);
  // The mail link can bring a new signed-in page in this same tab. Wait
  // for its first sync before leading an apparently empty list to the start.
  // A Steam return must wait even with local games. The first account answer
  // replaces the page that would otherwise claim the one-use return.
  return !isOver && (isEmpty || waitForOwner) && (is === "joining" || (is !== "in" && page !== started && (page?.signedIn ?? false)));
}

const linkNow = (): Link["is"] | null | undefined => (ownList.state.link ? ownList.state.link.is : started ? null : undefined);

/** Whether somebody is signed in, as the browser knows it. Until it does, what the server said with the page counts. */
export function useSignedIn(page: { signedIn: boolean } | undefined): boolean {
  const is = useSyncExternalStore(followList, linkNow, () => undefined);
  return is === undefined ? (page?.signedIn ?? false) : is === "in" || is === "joining";
}
