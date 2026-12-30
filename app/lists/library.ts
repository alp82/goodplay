import { useState } from "react";
import type { Book } from "./model";

export function useLibrary(store: string) {
  const [failure, fail] = useState(false);
  const [books, set] = useState<Book[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(store) ?? "[]");
    } catch {
      return [];
    }
  });
  function write(next: Book[]) {
    set(next);
    try {
      localStorage.setItem(store, JSON.stringify(next));
      fail(false);
    } catch {
      fail(true);
    }
  }
  return { books, write, failure };
}
