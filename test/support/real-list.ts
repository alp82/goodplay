import { chance } from "../../app/feel/chance.ts";
import type { TraitValue } from "../../core/fingerprint/answer.ts";
import traitList from "../../verify/traits.json" with { type: "json" };

/** The real list, whose words the pages know. Its labels don't matter here. */
const TRAITS = Object.entries(traitList.traits).map(([address, choices]) => {
  const [group, key] = address.split(".") as [string, string];
  const own = choices.split(" ").filter(Boolean);
  return { address, group, choices: own, trait: { key, label: key, means: `${key}.`, ...(own.length > 0 ? { part: "attributes", kind: "choices", choices: own.map((choice) => ({ key: choice, label: choice })) } : { part: "vector", kind: "score", rubric: "presence" }) } };
});

export const REAL_LIST = {
  version: "0.0.3-real",
  groups: [...Map.groupBy(TRAITS, ({ group }) => group)].map(([key, own]) => ({ key, label: key, traits: own.map(({ trait }) => trait) })),
  rubrics: { presence: { "0": "Not there", "3": "On the side", "7": "Matters most of the time", "10": "What the game is about" } },
};

/** Each game has a third of all traits, and always the same ones. */
export const anyTraits = (igdb: number): Record<string, TraitValue> =>
  Object.fromEntries(TRAITS.filter(({ address, choices }) => choices.length === 0 && chance(igdb, address) < 0.35).map(({ address }) => [address, 6 + Math.floor(5 * chance(address, igdb))]));
