import { catalogKey } from "../taste/catalog.ts";
import { useEffect, useSyncExternalStore } from "react";
import { hasChanges } from "../../core/taste/changes.ts";
import type { Link } from "../taste/list.ts";
import { followList, ownList } from "../taste/store.ts";
import { noteAccount, noteEvent } from "../insight.ts";
import { askServer, Sync } from "./sync.ts";

/** How often an open page looks whether another device has changed something. */
const LOOKS_EVERY = 20_000;

/** It comes with the page, for everybody. As a file of its own it was still on its way when somebody left, and what they had just said stayed here until they came back. */
export const sync = new Sync(ownList, askServer);
export async function syncNow(last = false): Promise<boolean> {
  const { link } = ownList.state;
  if (!link || link.is === "ended") return true;
  const ok = await sync.now(last);
  if (!ok || last) return ok;
  try {
    if (!localStorage.getItem(catalogKey("goodplay.collections"))) return true;
  } catch {
    // When the browser offers no storage there are no saved lists to send.
    return true;
  }
  try {
    return (await import("../lists/sync.ts")).flush();
  } catch {
    // A failed module load must not allow sign-out to clear unsent lists.
    return false;
  }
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
    void ownList.turn(() => {
      // Until this turn starts, an empty list may still be about to join.
      started = page;
      if (page.signedIn) ownList.join();
      void syncNow();
    });
  }, [page]);
  useEffect(() => {
    let sent = ownList.state.link;
    noteAccount(sent?.is === "in" ? sent.account : null);
    const changed = () => {
      const { link } = ownList.state;
      if (link?.is === "in") noteAccount(link.account);
      else if (!link || link.is === "ended") noteAccount(null);
      if (sent?.is === "joining" && link?.is === "in") {
        let way = "account";
        try { way = localStorage.getItem("goodplay.last-way") || way; } catch { /* empty */ }
        noteEvent("signed_in", { way });
      }
      if (link !== sent && link?.is === "in" && hasChanges(link.waiting)) void syncNow();
      sent = link;
    };
    const look = () => {
      if (document.visibilityState !== "visible") return;
      // A suspended tab may have missed the storage event.
      void ownList.turn(() => {
        if (!ownList.current(ownList.state.link)) ownList.reread(null);
        void syncNow();
      });
    };
    // A phone may never come back to a page that it hides.
    const hide = () => {
      if (document.visibilityState !== "hidden") return;
      ownList.finishPresses();
      const { link } = ownList.state;
      if (link?.is === "in" && hasChanges(link.waiting)) void syncNow(true);
    };
    const stop = followList(changed);
    const timer = setInterval(look, LOOKS_EVERY);
    addEventListener("online", look);
    addEventListener("focus", look);
    addEventListener("pageshow", look);
    addEventListener("pagehide", ownList.finishPresses);
    document.addEventListener("visibilitychange", look);
    document.addEventListener("visibilitychange", hide);
    return () => {
      stop();
      clearInterval(timer);
      removeEventListener("online", look);
      removeEventListener("focus", look);
      removeEventListener("pageshow", look);
      removeEventListener("pagehide", ownList.finishPresses);
      document.removeEventListener("visibilitychange", look);
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
}

/** A sign-in link may bring another page before the browser knows whose list to show. */
export function isJoining(page: { signedIn: boolean } | undefined, link: Link | null) {
  return link?.is === "joining" || (link?.is !== "in" && page !== started && page?.signedIn === true);
}

const linkNow = (): Link["is"] | null | undefined => (ownList.state.link ? ownList.state.link.is : started ? null : undefined);

/** Whether somebody is signed in, as the browser knows it. Until it does, what the server said with the page counts. */
export function useSignedIn(page: { signedIn: boolean } | undefined): boolean {
  const is = useSyncExternalStore(followList, linkNow, () => undefined);
  return is === undefined ? (page?.signedIn ?? false) : is === "in" || is === "joining";
}
