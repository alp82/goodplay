import type { CatalogQuery } from "../../core/catalog/query.ts";
import { both, inQuotes } from "../../core/language.ts";

/** What pages are called in a tab, in a search engine and where somebody shares them. */
export const allBy: Record<CatalogQuery["sort"], string> = both(
  { popular: "All games", relevance: "All games", best: "The highest scores", newest: "The newest games", name: "All games from A to Z" },
  { popular: "Alle Spiele", relevance: "Alle Spiele", best: "Die höchsten Wertungen", newest: "Die neuesten Spiele", name: "Alle Spiele von A bis Z" },
);
export const gamesFor = both((text: string) => `Games for "${text}"`, (text) => `Spiele zu ${inQuotes(text)}`);
export const gamesOf = both((year: number) => `Games of ${year}`, (year) => `Spiele aus ${year}`);
export const slogan = both("GoodPlay – find a game worth playing", "GoodPlay – finde ein Spiel, das sich lohnt");

/** What stands on a picture for a shared link, and what it is called for whoever can't see it. */
export const veiledGame = both("Veiled game", "Verdecktes Spiel");
export const veiledCovers = both(" with veiled covers", " mit verdeckten Covern");
export const pictureNames = both({ all: "All games", you: "For you", top: "Top games" }, { all: "Alle Spiele", you: "Für dich", top: "Top-Spiele" });