import { both } from "../../core/language.ts";

/** "Which game is it?" */
export const turnCard = both("Turn over a card", "Karte umdrehen");
export const whichGame = both("Which game is it?", "Welches Spiel ist das?");
export const riddleIs = both(
  "Six cards say how a well-known game feels, and five covers hang below them. The fewer cards you need, the better.",
  "Sechs Karten sagen, wie sich ein bekanntes Spiel anfühlt, und darunter hängen fünf Cover. Je weniger Karten du brauchst, desto besser.",
);
export const notThis = both((name: string) => `Not ${name}. `, (name) => `Nicht ${name}. `);
export const nextGame = both("Next game", "Nächstes Spiel");
export const seeGame = both("See this game", "Spiel ansehen");
export const anotherCard = both("Another card", "Noch eine Karte");
export const riddleResult = both((cards: number, best: number | null) => {
  const found = `Found with ${cards} ${cards === 1 ? "card" : "cards"}`;
  if (best === null) return found;
  return cards < best ? `${found}, your best so far` : `${found}. Your best: ${best}`;
}, (cards, best) => {
  const found = `Mit ${cards} ${cards === 1 ? "Karte" : "Karten"} erraten`;
  if (best === null) return found;
  return cards < best ? `${found}, dein Rekord` : `${found}. Dein Rekord: ${best}`;
});
