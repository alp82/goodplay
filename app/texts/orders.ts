import type { Sort } from "../../core/catalog/query.ts";
import { both } from "../../core/language.ts";

/** In which order games can stand. */
/** "Top games". */
export const ORDERS: Record<Sort, string> = both(
  { best: "Best", popular: "Most popular", newest: "Newest", name: "A to Z", relevance: "Best match" },
  { best: "Beste", popular: "Beliebteste", newest: "Neueste", name: "A bis Z", relevance: "Passendste" },
);
