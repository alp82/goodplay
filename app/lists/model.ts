import type { Entry } from "../../core/lists.ts";
export { make, type Entry, type Book } from "../../core/lists.ts";
export interface Game extends Entry {
  name: string;
  slug: string;
  coverImageId: string | null;
  releaseYear: number | null;
}
