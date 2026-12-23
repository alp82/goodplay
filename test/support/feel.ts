import type { Database } from "../../core/db/client.ts";
import type { TraitValue } from "../../core/fingerprint/answer.ts";
import { checkDefinition, type TraitList } from "../../core/fingerprint/definition.ts";

const score = (key: string, label: string) => ({ key, label, part: "vector", kind: "score", rubric: "presence", means: `How much ${label.toLowerCase()} there is.` });
const choices = (key: string, label: string, ...own: [key: string, label: string][]) => ({
  key, label, part: "attributes", kind: "choices", means: `The ${label.toLowerCase()} of the game.`, choices: own.map(([choice, name]) => ({ key: choice, label: name })),
});

/** A short list with addresses that other words and blends know, and enough scores to tell games apart. */
export const FEEL_DEFINITION = {
  version: "0.0.2-feel",
  groups: [
    { key: "feel", label: "How it feels", traits: [score("tension", "Tension"), score("fear", "Fear"), score("calm", "Calm"), score("coziness", "Coziness"), score("loneliness", "Being alone"), score("curiosity", "Curiosity"), score("adrenaline", "Adrenaline")] },
    { key: "humor", label: "Humor", traits: [score("amount", "How funny it is")] },
    { key: "fight", label: "Fighting", traits: [score("amount", "How much is fighting"), score("sneaking", "Sneaking"), score("armies", "Commanding armies")] },
    { key: "move", label: "Moving", traits: [score("exploring", "Exploring"), score("racing", "Racing"), score("sailing", "Sailing and boats")] },
    { key: "think", label: "Thinking", traits: [score("logic", "Pure logic"), score("spatial", "Shapes and space"), score("deduction", "Detective work"), score("strategy", "Long-term planning")] },
    { key: "make", label: "Making", traits: [score("farming", "Farming"), score("crafting", "Crafting")] },
    { key: "challenge", label: "Challenge", traits: [score("difficulty", "How hard it is")] },
    { key: "story", label: "Story", traits: [score("importance", "How much the story matters")] },
    { key: "together", label: "Together", traits: [score("against", "Against people"), score("with", "With people"), { key: "couch", label: "On one couch", part: "attributes", kind: "flag", means: "Two can play on one screen." }] },
    { key: "shape", label: "Shape", traits: [choices("sitting", "One sitting", ["under_5", "Under 5 minutes"], ["m5_15", "5 to 15 minutes"], ["h1_2", "1 to 2 hours"])] },
    {
      key: "world", label: "World",
      traits: [score("nature", "Wild nature"), choices("places", "Places", ["ship", "Ship"], ["lighthouse", "Lighthouse"], ["castle", "Castle"], ["farm", "A farm"], ["underwater", "Under water"])],
    },
  ],
  rubrics: { presence: { "0": "Not there", "3": "On the side", "7": "Matters most of the time", "10": "What the game is about" } },
};

export const feelList = (): TraitList => checkDefinition(FEEL_DEFINITION).list!;

/** What is left out here was judged as not there. */
export interface Judged {
  traits: Record<string, TraitValue>;
  unknown?: string[];
}

const HORROR: Judged["traits"] = { "feel.tension": 8, "feel.fear": 9, "feel.loneliness": 8, "feel.curiosity": 6, "move.exploring": 5, "story.importance": 6, "challenge.difficulty": 4 };
const SIEGE: Judged["traits"] = { "feel.tension": 6, "fight.amount": 6, "fight.armies": 9, "think.strategy": 9, "challenge.difficulty": 7, "make.crafting": 2, "world.nature": 3 };
const PUZZLE: Judged["traits"] = { "think.logic": 9, "think.spatial": 8, "feel.calm": 5, "feel.curiosity": 5, "challenge.difficulty": 6 };
const KART: Judged["traits"] = { "move.racing": 10, "feel.adrenaline": 8, "humor.amount": 6, "together.against": 9, "together.couch": true };
const FARM: Judged["traits"] = { "make.farming": 9, "make.crafting": 7, "feel.calm": 8, "feel.coziness": 9, "world.nature": 5 };
const CASE: Judged["traits"] = { "think.deduction": 9, "story.importance": 9, "feel.curiosity": 8, "humor.amount": 5, "feel.tension": 3 };

/** Six kinds of games that have little to do with each other. */
export const KINDS = { farm: FARM, horror: HORROR, siege: SIEGE, puzzle: PUZZLE, kart: KART, crime: CASE };

/** Judgements for games of the made-up catalog, by their number there. */
export const JUDGED: Record<number, Judged> = {
  1: { traits: { ...SIEGE, "world.places": ["castle"] } },
  2: { traits: { ...SIEGE, "feel.tension": 5, "story.importance": 4, "world.places": ["castle"] } },
  9: { traits: { "feel.calm": 7, "feel.loneliness": 6, "world.nature": 9, "move.exploring": 7, "story.importance": 6, "feel.coziness": 4 } },
  10: { traits: { ...HORROR, "world.places": ["lighthouse"], "shape.sitting": ["h1_2"] } },
  11: { traits: { ...HORROR, "feel.fear": 8, "fight.sneaking": 7, "world.places": ["lighthouse"] } },
  12: { traits: { "make.crafting": 8, "move.exploring": 9, "feel.tension": 5, "feel.fear": 3, "feel.loneliness": 7, "world.places": ["underwater"] } },
  15: { traits: { "feel.tension": 9, "feel.fear": 5, "challenge.difficulty": 8, "make.crafting": 3, "world.places": ["ship", "underwater"] }, unknown: ["story.importance"] },
  16: { traits: { ...KART, "shape.sitting": ["m5_15"] } },
  18: { traits: { ...KART, "humor.amount": 7, "shape.sitting": ["m5_15"] } },
  19: { traits: { ...PUZZLE, "shape.sitting": ["under_5"] } },
  20: { traits: { ...FARM, "world.places": ["farm"] } },
  23: { traits: { ...PUZZLE, "think.logic": 8, "think.spatial": 10, "feel.tension": 2 } },
  26: { traits: { "feel.coziness": 8, "feel.calm": 7, "think.spatial": 5, "humor.amount": 4 }, unknown: ["feel.fear"] },
  27: { traits: { "make.crafting": 6, "think.strategy": 5, "feel.tension": 5, "move.exploring": 4, "world.places": ["ship"] } },
  28: { traits: { ...CASE } },
  29: { traits: { ...CASE, "feel.tension": 5 } },
  30: { traits: { "feel.adrenaline": 7, "challenge.difficulty": 9, "move.exploring": 3 } },
  1203: { traits: { ...FARM, "feel.coziness": 7, "think.strategy": 4, "world.places": ["farm"] } },
};

const idsOf = async (sql: Database): Promise<Map<number, number>> => new Map((await sql<{ id: number; igdb: number }[]>`select id, igdb_id as igdb from games`).map(({ id, igdb }) => [igdb, id]));

/** Starts the list and writes fingerprints straight into the calculated table. How answers become one is tested elsewhere. */
export async function writeFeel(sql: Database, judged: Record<number, Judged>, definition: { version: string } = FEEL_DEFINITION): Promise<void> {
  const { version } = definition;
  await sql`insert into fingerprint_lists (version, definition, started_at) values (${version}, ${sql.json(definition as never)}, now() + interval '1 day') on conflict do nothing`;
  const ids = await idsOf(sql);
  for (const [igdb, { traits, unknown = [] }] of Object.entries(judged)) {
    await sql`
      insert into fingerprints (version, game_id, state, disputed, answers, traits, unknown, calculated_at)
      values (${version}, ${ids.get(Number(igdb))!}, 'settled', false, 1, ${sql.json(traits)}, ${unknown}, clock_timestamp())
      on conflict (version, game_id) do update set traits = excluded.traits, unknown = excluded.unknown, calculated_at = excluded.calculated_at`;
  }
}
