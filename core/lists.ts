export const SHARED_GAMES = 1000;

export const MAX_TIERS = 10;
export interface Tier {
  id?: string;
  name: string;
  colour: string;
}
// Older lists only have the six original positions.
export const identified = (g: Tier, i: number) => ({ ...g, id: g.id ?? String(i) });

export interface Entry {
  id: number;
  note: string;
  tier: number;
}
export interface Book {
  audience?: "public" | "private" | "link";
  key: string;
  title: string;
  items: Entry[];
  groups: Tier[];
  design: number;
}
export function make(title: string, ids: number[]): Book {
  return {
    key: crypto.randomUUID(),
    title,
    design: 1,
    groups: ["S", "A", "B", "C", "D", "F"].map((name, i) => ({
      id: String(i),
      name,
      colour: ["#ff9792", "#ffc48e", "#f4db88", "#9bdab1", "#9bcdf1", "#c4a4e8"][i]!,
    })),
    items: [...new Set(ids)].map((id) => ({ id, note: "", tier: -1 })),
  };
}

// A deliberately short filter, also applied to tier names. Keep the draft
// editable and never substitute or redact what the owner wrote.
const abusive = /\b(?:nigg(?:er|a)s?|faggots?|kikes?|cunts?|arschloch|hurensohn|fotze|schwuchtel|neger|heil hitler|sieg heil)\b/iu;
export function filtered(book: Book) {
  const match = (text: string) => abusive.test(text.normalize("NFKC").replace(/\p{Cf}/gu, ""));
  return match(book.title) || book.groups.some((g) => match(g.name));
}
export function readyToShow(book: Book | null): boolean {
  return !!book && !!book.title.trim() && book.items.length > 0 && book.items.length <= SHARED_GAMES && !filtered(book);
}

export function unfinished(book: Book) {
  if (!book.title.trim()) return "title";
  if (!book.items.length) return "games";
  if (book.design === 0) {
    if (book.groups.some((g) => !g.name.trim())) return "label";
    if (book.items.some((g) => g.tier < 0)) return "unranked";
  }
  return null;
}
export function readyToPublish(book: Book) {
  return !unfinished(book) && readyToShow(book);
}
