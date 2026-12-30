import { useEffect, useState } from "react";
import type { Book } from "./model";
import { ownList, useTaste } from "../taste/store";
import { eventName, flush, read, revise, soon, storageKey, store, visible } from "./sync";

export function useLibrary() {
  const { link } = useTaste();
  const owner = link?.is === "in" ? link.account : null;
  const [failure, fail] = useState(false);
  const [shelf, set] = useState(() => {
    try {
      return read(owner);
    } catch {
      return { owner, rows: [] };
    }
  });
  const books = visible(shelf);
  useEffect(() => {
    function update() {
      if (!ownList.current(link)) return;
      try {
        set(read(owner));
      } catch {
        fail(true);
      }
    }
    function follow(e: StorageEvent) {
      if (e.key === storageKey || !e.key) update();
    }
    addEventListener(eventName, update);
    addEventListener("storage", follow);
    update();
    if (owner) void flush();
    return () => {
      removeEventListener(eventName, update);
      removeEventListener("storage", follow);
    };
  }, [owner, link]);
  function write(next: Book[], saved?: () => void) {
    // Keep the text cursor where it was while waiting for the browser lock.
    const optimistic = revise(shelf, books, next);
    set(optimistic);
    void ownList.press(() => {
      if (!ownList.current(link)) return;
      try {
        store(revise(read(owner), books, next));
        fail(false);
        if (owner) soon();
        saved?.();
      } catch {
        fail(true);
      }
    });
  }
  return { books, write, failure, shelf };
}
