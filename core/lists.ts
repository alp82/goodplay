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
