import type { Book } from "./model";

export function download(books: Book[]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(books, null, 2)], { type: "application/json" }));
  a.download = "goodplay.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
