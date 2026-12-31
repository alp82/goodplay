import { make as draft, type Entry, type Book } from "../../core/lists.ts";
export { type Entry, type Book } from "../../core/lists.ts";
// Only a new editor which shows the audience notice supplies this default.
// Older browsers and pre-release drafts have no audience and stay unlisted.
export function make(title: string, ids: number[]): Book {
  return { ...draft(title, ids), audience: "public" };
}
export interface Game extends Entry {
  name: string;
  slug: string;
  coverImageId: string | null;
  releaseYear: number | null;
}
