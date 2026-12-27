import { AREAS as NAMES } from "../texts/areas.ts";

/**
 * The six areas of a game's feel. A fingerprint has 26 groups, and nobody can
 * tell 26 colors apart. Each area has a name, a color and a sign, and the
 * color never stands alone.
 */
export const AREAS = ["mood", "action", "brains", "building", "story", "world"] as const;
export type Area = (typeof AREAS)[number];

export interface AreaLook {
  name: string;
  /**
   * They stay apart from each other and from the four colors that are taken:
   * critics, players, somebody's own taste and what puts them off. For
   * color-blind people too. All of them can be text on the dark wall.
   */
  color: string;
  /** A path for `<Icon>`'s frame of 24 by 24. */
  sign: string;
}

export const AREA: Record<Area, AreaLook> = {
  mood: { name: NAMES.mood, color: "#bb74f7", sign: "M4.500 5c4.700 1.700 10.300 1.700 15 0v7c0 4.500-3.500 8.500-7.500 8.500S4.500 16.500 4.500 12zM8.200 10.700h1.600M14.200 10.700h1.600M9.500 15.200h5" },
  action: { name: NAMES.action, color: "#faee5a", sign: "M13.500 3 5.500 13.500H11L10 21l8.500-11H13z" },
  brains: { name: NAMES.brains, color: "#6ff6ee", sign: "M12 3.500a6 6 0 0 0-3.700 10.700c.7.600 1 1.300 1 2.300h5.400c0-1 .3-1.700 1-2.300A6 6 0 0 0 12 3.500M10 20.200h4" },
  building: { name: NAMES.building, color: "#edcdb8", sign: "M13 9 5 17a1.900 1.900 0 0 0 0 2.700 1.900 1.900 0 0 0 2.700 0L15.500 12M9.500 5.500C12 3.500 15 3.300 17 5l2 2 1.500-.500 1 2.500-4 4-2.500-1 .5-1.500-3-3c-.8-.8-1.800-1.300-3-2z" },
  story: { name: NAMES.story, color: "#828cc0", sign: "M12 6.500C10.200 5.200 7.500 4.700 4 4.800v13c3.500-.1 6.200.4 8 1.700 1.800-1.300 4.500-1.800 8-1.700v-13c-3.500-.1-6.200.4-8 1.700v13" },
  world: { name: NAMES.world, color: "#3db35a", sign: "M2.500 19 9 8l4 6.500 2.500-4L21.500 19zM17.500 4.800v.3" },
};

/** Where a group belongs. What a game asks of somebody or is good for is practical, and has no area. */
const GROUPS: Record<string, Area> = {
  feel: "mood", humor: "mood", sound: "mood",
  fight: "action", move: "action", survive: "action", controls: "action", challenge: "action", play: "action", together: "action", growth: "action",
  think: "brains",
  make: "building",
  story: "story", lead: "story", theme: "story", people: "story",
  world: "world", look: "world", view: "world", shape: "world", freedom: "world",
};

/** Traits that belong somewhere else than their group. "Turns" are nothing for fast hands. */
const ELSEWHERE: Record<Area, string> = {
  mood: "together.with together.party together.hanging_out play.waiting play.pretend shape.quiet_stretches any.horror any.music any.singing any.dancing any.multiplayer",
  action: "shape.runs shape.matches shape.stages shape.deadline shape.endless shape.replay asks.exertion any.pirates any.ninjas_samurai any.vikings",
  brains:
    "feel.aha fight.armies make.diplomacy play.cards play.deckbuilding play.board_game play.gambling play.drafting play.completing_sets play.merging play.guiding play.table_games controls.turn_based controls.indirect controls.menus controls.multitasking " +
    "challenge.brain challenge.opacity challenge.luck growth.synergies growth.knowing growth.lineup shape.one_idea shape.new_ideas freedom.approach freedom.experiments freedom.foreseen freedom.ways_to_win together.deception asks.learning asks.attention any.puzzles any.chess any.hacking any.detective any.heists",
  building: "growth.technology growth.ever_bigger growth.generations growth.team play.watching_it_run survive.carrying shape.home_base any.food any.fishing",
  story: "shape.quests shape.side_content shape.set_pieces freedom.story_choices freedom.moral_choices freedom.role asks.reading any.superheroes any.spies any.war any.love any.queer any.mental_health",
  world: "growth.collecting growth.looks move.exploring move.trekking move.wayfinding move.secrets survive.needs survive.harsh_nature play.simulating play.poking play.outdoors play.pastimes together.shared_world together.player_economy asks.aged any",
};
/** How long a game takes and how it saves says nothing about its world. */
const PRACTICAL = new Set(["shape.sitting", "shape.length", "shape.saving", "shape.updates", "shape.missable", "shape.again", "any.short_sessions", "any.short_game", "any.weekend_game", "any.long_game", "any.paid_luck", "any.animals_hurt"]);

const PLACED: ReadonlyMap<string, Area> = new Map([
  ...Object.entries(GROUPS) as [string, Area][],
  ...AREAS.flatMap((area) => ELSEWHERE[area].split(" ").map((address): [string, Area] => [address, area])),
]);

/** The area of a trait, or of a choice such as `world.places.ship`. Null for what is practical, such as how long it takes. */
export function areaOf(address: string): Area | null {
  const [group, trait] = address.split(".");
  if (PRACTICAL.has(`${group}.${trait}`)) return null;
  return PLACED.get(`${group}.${trait}`) ?? PLACED.get(group!) ?? null;
}
