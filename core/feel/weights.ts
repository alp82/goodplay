import type { TraitList } from "../fingerprint/definition.ts";
import type { Aspect } from "./aspects.ts";
import { BLEND_GROUP } from "./blends.ts";

/**
 * How much each group counts when two games are compared. What you do and how
 * it feels makes two games alike more than where they are set. Other groups
 * count as 1.
 */
export const GROUPS: Record<string, number> = {
  feel: 1.3, fight: 1.2, move: 1.2, think: 1.5, make: 1.3, people: 1.2, play: 1.3, survive: 1.2, controls: 1.1, challenge: 1, growth: 1,
  shape: 1.3, freedom: 1, together: 1.2, view: 0.8, asks: 0.7, warnings: 0.3, humor: 0.9, story: 1, lead: 0.5, theme: 0.6, world: 0.6, look: 0.7, sound: 0.6,
};
/** A game has far more choices than scores, so each of them counts for less. */
const CHOICE = 0.3;
/** The traits whose choices say what a game is like. The others say what it costs, runs on or is suited for. */
const TELLING_CHOICES = new Set([
  "kind.names", "world.places", "world.periods", "world.beings", "world.regions", "theme.subjects", "story.kind_of_story", "story.motifs", "story.drives", "story.bonds",
  "lead.role", "lead.who", "make.in_charge_of", "play.power", "play.sports", "play.table_games", "play.music_play", "move.vehicles", "think.puzzle_kinds", "look.technique",
]);

/** How much an aspect counts, before its rarity. */
export function weightOf(list: TraitList, { address, kind, group }: Aspect): number {
  // A blend would say again what its parts say.
  if (group.key === BLEND_GROUP.key) return 0;
  const weight = GROUPS[group.key] ?? 1;
  if (kind === "choice") return TELLING_CHOICES.has(traitOf(address)) ? CHOICE * weight : 0;
  return list.traits.get(address)?.part === "vector" ? weight : 0;
}

/** "world.places" for "world.places.ship". */
export const traitOf = (address: string): string => address.replace(/^([^.]+\.[^.]+)\..+$/, "$1");
