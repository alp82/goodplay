import { type Side, withSide } from "../../core/catalog/query.ts";

/** Three piles of cards: how it feels, what somebody does, and where. Every word in one is a card. */
export const PILES = {
  feeling: { back: "a feeling", holds: /^(?:feel|humor)\./ },
  deed: { back: "something to do", holds: /^(?:fight|move|think|make|play|people)\.[a-z_]+$/ },
  place: { back: "a place", holds: /^world\.(?:places|periods|beings)\./ },
} as const;
export type Pile = keyof typeof PILES;
export const PILE_NAMES = Object.keys(PILES) as Pile[];

/** The cards that lie face up, by the address of what is on them. It is the page's own address, so "back" finds them again. */
export type Drawn = Partial<Record<Pile, string>>;

export function readDrawn(params: URLSearchParams): Drawn {
  return Object.fromEntries(PILE_NAMES.flatMap((pile) => {
    const key = params.get(pile);
    return key && PILES[pile].holds.test(key) ? [[pile, key]] : [];
  }));
}

/** The piles that somebody asks for the next card of. */
export const readTurns = (params: URLSearchParams): Pile[] => PILE_NAMES.filter((pile) => params.getAll("turn").includes(pile));

export function drawPath(drawn: Drawn, side: Side, turns: Pile[] = []): string {
  const params = new URLSearchParams([...PILE_NAMES.flatMap((pile) => (drawn[pile] ? [[pile, drawn[pile]]] : [])), ...turns.map((pile) => ["turn", pile])]);
  return withSide(params.size > 0 ? `/draw?${params}` : "/draw", side);
}
