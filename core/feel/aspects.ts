import type { TraitList } from "../fingerprint/definition.ts";
import { BLEND_GROUP, BLENDS, partsOf } from "./blends.ts";

/**
 * The smallest thing one can search by: a score or a flag of the list, a
 * single choice of a trait that has several, or a blend of some of these.
 */
export interface Aspect {
  /**
   * `group.trait` such as "feel.tension", `group.trait.choice` such as
   * "world.places.ship", or "any.ships" for a blend. Links are made of it.
   */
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

/** Below its trait a "1" is clear, and alone it says nothing. */
const WHOLE_LABELS: Record<string, (label: string) => string> = {
  "together.group": (label) => (label === "1" ? "1 player" : `${label} players`),
  "good_for.ages": (label) => (/^\d/.test(label) ? `Ages ${label}` : label),
};

/** The blends first, then everything else in the order of the list. A blend that the list has no part of is left out. */
export function aspectsOf(list: TraitList): Map<string, Aspect> {
  const own = ownAspects(list);
  const blends = BLENDS.filter((blend) => partsOf(blend).some(({ address }) => own.has(address))).map(({ key, label, means }): Aspect => ({
    address: `${BLEND_GROUP.key}.${key}`, kind: "score", label, within: BLEND_GROUP.label, group: BLEND_GROUP, means,
  }));
  return new Map([...blends.map((blend) => [blend.address, blend] as const), ...own]);
}

function ownAspects(list: TraitList): Map<string, Aspect> {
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
        aspects.set(own, { address: own, kind: "choice", label: WHOLE_LABELS[address]?.(choice.label) ?? choice.label, within: trait.label, group, means });
      }
    }
  }
  return aspects;
}
