import { isFromCollector, MAGAZINES } from "../critics/index.ts";
import { isAllowedUrl } from "../wikidata/links.ts";
import { linkIn, namedFootnotes, plainText, splitFootnotes, templatesIn } from "./markup.ts";

export const TEMPLATE = "Template:Video game reviews";
/** The template and the other names that lead to it. */
const TABLE = /\{\{\s*(?:template:\s*)?(?:video[ _]game[ _](?:multiple[ _]console[ _])?reviews?|vg[ _]?reviews?|vgr)\s*(?=[|}<\n])/gi;

/** What stands beside a magazine instead of a score when the scores are in columns, one for each platform. */
const NO_SCORE = /^(?:true|yes|no|n\/?a|tba|tbd|—|–|-)?$/i;
/** Whatever is longer is a sentence about the review. */
const LONGEST_SCORE = 120;
const LONGEST_NAME = 80;
/** In December 2026 the longest table had 79. */
const MOST_REVIEWS = 500;

export interface Review {
  reviewer: string;
  /** As the article has it: "8.4/10", "32/40" or "PSP: B+". */
  score: string;
  /** Where the review can be read. */
  url: string | null;
}

/**
 * The reviews in an article's table. Its first one is about the game that the
 * article is about. Further ones are about add-ons, sequels and other versions.
 */
export function readReviews(article: string): Review[] {
  const text = article.replace(/<!--[\s\S]*?-->/g, "");
  let notes: Map<string, string> | undefined;
  for (const fields of templatesIn(text, TABLE)) {
    notes ??= namedFootnotes(text);
    const reviews = readTable(fields, notes);
    if (reviews.length > 0) return reviews.slice(0, MOST_REVIEWS);
  }
  return [];
}

function readTable(fields: [field: string, value: string][], notes: ReadonlyMap<string, string>): Review[] {
  const others = new Map(fields.flatMap(([field, value]) => (/^rev\d+$/i.test(field) ? [[field.toLowerCase(), value]] : [])));
  return fields.flatMap(([field, value]): Review[] => {
    const other = /^(rev\d+)(?:score(?:_\w+)?|_\w+)$/i.exec(field)?.[1]!.toLowerCase();
    const named = other === undefined ? MAGAZINES.get(field) ?? MAGAZINES.get(field.replace(/_\w+$/, "")) : others.get(other);
    // Collectors have fields of their own (MC, GR, OC and agg1), and those aren't among the magazines. So
    // they are dropped here, before anything else looks at their numbers, like one that somebody wrote down as a magazine.
    if (!named) return [];
    const name = splitFootnotes(named, notes);
    const reviewer = plainText(name.text);
    const { text, footnotes } = splitFootnotes(value, notes);
    const score = plainText(text);
    // A score that is cited from a collector is the collector's word for it.
    if ([named, value, name.text, text, reviewer, score].some(isFromCollector)) return [];
    if ([...name.footnotes, ...footnotes].some((note) => isFromCollector(note) || isFromCollector(plainText(note)))) return [];
    if (!reviewer || reviewer.length > LONGEST_NAME || NO_SCORE.test(score) || score.length > LONGEST_SCORE) return [];
    return [{ reviewer, score, url: footnotes.map(linkIn).find((url) => url !== null && isAllowedUrl(url)) ?? null }];
  });
}
