import { make as draft, type Entry, type Book } from "../../core/lists.ts";
export { type Entry, type Book } from "../../core/lists.ts";
// A new draft is never published by saving or signing in.
// Older browsers and pre-release drafts have no audience and stay unlisted.
export function make(title: string, ids: number[]): Book {
  return { ...draft(title, ids), audience: "private" };
}
export interface Game extends Entry {
  name: string;
  slug: string;
  coverImageId: string | null;
  releaseYear: number | null;
}
