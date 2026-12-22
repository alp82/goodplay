import { type Judgement, KNOWS, type TraitValue } from "../core/fingerprint/answer.ts";
import { checkDefinition, SECTION, type TraitList } from "../core/fingerprint/definition.ts";

const score = (key: string, label: string, means: string) => ({ key, label, part: "vector", kind: "score", rubric: "presence", means });

/** An invented list for tests and the demo. It has every kind of trait and says nothing about the real one. */
export const MADE_UP_DEFINITION = {
  version: "0.0.1-made-up",
  groups: [
    {
      key: "creatures",
      label: "Creatures",
      traits: [
        score("birds", "Birds", "How much the game is about birds. Dragons don't count."),
        score("bees", "Bees", "How much the game is about bees and their keepers."),
        { key: "talking", label: "Talking animals", part: "attributes", kind: "flag", means: "At least one animal speaks." },
      ],
    },
    {
      key: "weather",
      label: "Weather",
      traits: [
        score("storm", "Storm", "How often bad weather decides what happens."),
        score("warmth", "Warmth", "How warm the world feels."),
        {
          key: "seasons", label: "Seasons", part: "attributes", kind: "choices", means: "The seasons that the game shows.",
          choices: [{ key: "spring", label: "Spring" }, { key: "summer", label: "Summer" }, { key: "autumn", label: "Autumn" }, { key: "winter", label: "Winter" }],
        },
      ],
    },
    {
      key: "house",
      label: "House",
      traits: [
        score("doors", "Doors", "How much there is to open."),
        score("lamps", "Lamps", "How much light has to be kept burning."),
        { key: "cellar", label: "Cellar", part: "attributes", kind: "flag", means: "There is a cellar to go down into." },
        { key: "rent", label: "Rent", part: "attributes", kind: "score", rubric: "presence", means: "How much somebody has to be paid to stay." },
      ],
    },
  ],
  rubrics: { presence: { "0": "Not there", "3": "On the side", "7": "Matters most of the time", "10": "What the game is about" } },
};

export function madeUpList(): TraitList {
  return checkDefinition(MADE_UP_DEFINITION).list!;
}

/** A number from 0 to 1 that is always the same for the same words. */
function chance(...words: (string | number)[]): number {
  let hash = 2_166_136_261;
  for (const letter of words.join("|")) hash = Math.imul(hash ^ letter.codePointAt(0)!, 16_777_619);
  hash = Math.imul(hash ^ (hash >>> 15), 2_246_822_507);
  hash = Math.imul(hash ^ (hash >>> 13), 3_266_489_909);
  return ((hash ^ (hash >>> 16)) >>> 0) / 4_294_967_296;
}

/**
 * An invented judgement for any list. Different writers mostly agree about a
 * game, as they would about a real one, and now and then don't.
 */
export function madeUpJudgement(list: TraitList, game: number, writer: string): Judgement {
  const traits: Record<string, TraitValue> = {};
  const unknown: string[] = [];
  const knowledge = chance(game, "knows");
  for (const trait of list.traits.values()) {
    const own = chance(game, trait.address);
    const mood = chance(game, trait.address, writer);
    if (own > 0.97) unknown.push(trait.address);
    else if (own < 0.6 && mood < 0.97) continue;
    else if (trait.kind === "flag") traits[trait.address] = true;
    else if (trait.kind === "score") {
      traits[trait.address] = Math.min(10, Math.max(1, Math.round(1 + chance(game, trait.address, "how much") * 9 + (mood - 0.5) * 3)));
    } else {
      const chosen = trait.choices.filter(({ key }) => chance(game, trait.address, key) < 0.4).map(({ key }) => key);
      if (chosen.length > 0) traits[trait.address] = chosen;
    }
  }
  return { knows: knowledge < 0.03 ? KNOWS[2] : knowledge < 0.2 ? KNOWS[1] : KNOWS[0], traits, unknown };
}

/** A judgement in the form in which writers hand it in. */
export function asHandedIn(game: number, list: TraitList, { knows, traits, unknown }: Judgement): Record<string, unknown> {
  const sections: Record<string, Record<string, Record<string, TraitValue>>> = {};
  for (const [address, value] of Object.entries(traits)) {
    const trait = list.traits.get(address)!;
    const group = ((sections[SECTION[trait.kind]] ??= {})[trait.group] ??= {});
    group[address.slice(trait.group.length + 1)] = value;
  }
  return { game, version: list.version, knows, ...sections, ...(unknown.length > 0 ? { unknown } : {}) };
}
