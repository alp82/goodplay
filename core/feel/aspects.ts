import type { TraitList } from "../fingerprint/definition.ts";

/** The smallest thing one can search by: a score or a flag of the list, or a single choice of a trait that has several. */
export interface Aspect {
  /** `group.trait` such as "feel.tension", or `group.trait.choice` such as "world.places.ship". Links are made of it. */
  address: string;
  kind: "score" | "flag" | "choice";
  /** Such as "Tension" or "Ship". */
  label: string;
  /** What the label belongs to: "Places" for "Ship", and the name of the group for everything else. */
  within: string;
  group: { key: string; label: string };
  /** One or two sentences on what counts. A choice has the ones of its trait. */
  means: string;
}

export function aspectsOf(list: TraitList): Map<string, Aspect> {
  const aspects = new Map<string, Aspect>();
  for (const { key, label, traits } of list.groups) {
    const group = { key, label };
    for (const trait of traits) {
      const { address, means } = trait;
      if (trait.kind !== "choices") {
        aspects.set(address, { address, kind: trait.kind, label: trait.label, within: label, group, means });
        continue;
      }
      for (const choice of trait.choices) {
        const own = `${address}.${choice.key}`;
        aspects.set(own, { address: own, kind: "choice", label: choice.label, within: trait.label, group, means });
      }
    }
  }
  return aspects;
}
