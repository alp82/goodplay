import { describe, expect, test } from "vitest";
import { findAspects, understand } from "../core/feel/index.ts";
import { agreement, hear, heardIn, hearing, type Judgement, loadExtract, measure, onSurface, readJudgements, readQuestions, readSaved, readSayings, settled, SURFACES, type Surface, total } from "../core/judged/index.ts";
import { testDatabase } from "./support/database.ts";

/** So far may a kind of recommendation fall below the saved numbers, in points. */
const MOST_LOST = 1;
/** With more games that no judge has seen, the numbers say nothing. */
const MOST_UNJUDGED = 10;
const HELP = "`npm run judged` says which questions got worse, and docs/judged.md what to do about it.";

const questions = readQuestions();
const judgements = readJudgements();
const limit = readSaved("limit")!;

const sql = await testDatabase();
await loadExtract(sql);

describe("the recommendations", async () => {
  const measured = await measure(sql, questions, judgements);

  const groups = (Object.keys(SURFACES) as Surface[]).flatMap((surface) => (["open", "blind"] as const).map((part) => ({ surface, part })));
  test.each(groups)("of $surface ($part) are as good as they were", ({ surface, part }) => {
    const own = onSurface(measured, surface, part);
    const { first5, first12, unjudged } = total(own);
    const before = [0, 1].map((side) => own.flatMap(({ question }) => limit.questions[question.id]?.[side as 0 | 1] ?? []));
    const [then5, then12] = before.map((values) => values.reduce((sum, value) => sum + value, 0) / values.length);
    expect(unjudged, `Have the new results judged first. ${HELP}`).toBeLessThanOrEqual(MOST_UNJUDGED);
    expect(first5, `The first 5 were better. ${HELP}`).toBeGreaterThanOrEqual(then5! - MOST_LOST);
    expect(first12, `The first 12 were better. ${HELP}`).toBeGreaterThanOrEqual(then12! - MOST_LOST);
  });

  test("answer every question that they answered before", () => {
    const silent = measured.filter(({ question, first12 }) => first12 === null && limit.questions[question.id]?.[1] != null);
    expect(silent.length, "They bring up nothing any more, or mostly games that nobody has judged. docs/judged.md says how to have them judged.").toBe(0);
  });
});

describe("a sentence, with the whole list and the names of real games,", () => {
  const read = async (text: string) => {
    const { like, more, less, never, among, left } = await understand(sql, text);
    const said = (aspects: { address: string }[]) => aspects.map(({ address }) => address).join(" ");
    return Object.fromEntries(Object.entries({ like: like.map(({ name }) => name).join(", "), more: said(more), less: said(less), never: said(never), among: Object.values(among).filter(Boolean).join(" "), left: left.join(" ") }).filter(([, value]) => value !== ""));
  };

  test("and a few typed words begin with how many play", async () => {
    expect((await findAspects(sql, "something for two"))[0]!.address).toBe("together.group.two");
  });

  test.each([
    ["names a game before what should be different", "skyrim if it was in space", { like: "The Elder Scrolls V: Skyrim", more: "any.space" }],
    ["means the best known game of a series", "xcom with dragons instead of soldiers", { like: "XCOM 2", more: "any.dragons", less: "any.war" }],
    ["knows The Sims from a sim", "the sims without grinding", { like: "The Sims 4", never: "asks.grind" }],
    ["names no game when somebody likes a thing", "my son loves trains", { more: "good_for.with_children any.trains" }],
    ["asks for something with 'would like'", "i would like a farming game", { more: "kind.names.farming_sim" }],
    ["refuses with several words", "fishing, but nothing with ghosts and not with zombies", { more: "any.fishing", never: "any.ghosts any.zombies" }],
    ["refuses what somebody doesn't like", "i dont like horror", { never: "any.horror" }],
    ["says how old somebody is", "puzzles for a 7 year old", { more: "good_for.ages.age_6_7 any.puzzles" }],
    ["counts the one who asks among the friends", "racing with 3 friends", { more: "together.group.three_four move.racing" }],
    ["means a couch by a couch, and more than what two can play there", "something cozy for two on one couch", { more: "together.group.two feel.coziness good_for.couch_friends", among: "two-on-one-screen" }],
    ["says no more than how many", "something for two", { more: "together.group.two" }],
    ["knows one friend from strangers", "racing with one friend", { more: "move.racing together.with" }],
    ["takes a word as it is when it is one", "a career in curling", { more: "shape.again.new_career play.sport" }],
    ["guesses at a slip of the finger", "a mistery with puzzels", { more: "story.mystery any.puzzles" }],
    ["doesn't take a word for the label it stands in", "my whole family is broke", { more: "good_for.with_children asks.payments.free_game" }],
    ["knows what characters are like from how much they matter", "racing with funny characters", { more: "move.racing humor.amount" }],
    ["knows when a game was made from when it is set", "shooter from the 90s, set in the 80s", { more: "fight.guns world.periods.y1980s", among: "1990 1999" }],
    ["knows what somebody can play on", "scary, and we only have a switch", { more: "any.horror", among: "switch" }],
    ["wants a game that works without sound", "no sound", { more: "asks.works_without.sound" }],
    ["knows somebody on a train from a game about trains", "need a game for the train without internet", { more: "good_for.on_the_go asks.works_without.internet" }],
    ["refuses what somebody has had enough of", "im bored of open worlds, want something short", { more: "any.short_game", never: "shape.open_world" }],
    ["reads what is short and sloppy", "sth like stardew valey but in space", { like: "Stardew Valley", more: "any.space" }],
    ["knows what one can do beside a game", "a game to play while listening to podcasts", { more: "good_for.listening" }],
    ["counts the rest where a word fits nothing", "sumthing scarry with a zubbelwutz", { more: "any.horror", left: "zubbelwutz" }],
    ["knows a word that English borrowed", "gemütlich", { more: "feel.coziness" }],
    ["knows a trait by its whole label, even with a refusal in it", "love with someone who isn't human", { more: "story.bonds.nonhuman_love" }],
    ["names no game inside of a longer trait", "switching between two worlds", { more: "play.power.switch_worlds" }],
    ["names no game in what somebody refuses", "no tutorial, no mercy", { more: "challenge.opacity challenge.harshness" }],
    ["still knows a famous game that begins with a refusal", "no man's sky but smaller", { like: "No Man's Sky", more: "shape.dense" }],
    ["knows what runs on a computer from runs", "runs well on my old laptop", { more: "asks.computer.old_laptop" }],
    ["still knows runs where nothing runs on a computer", "runs, and a dragon", { more: "shape.runs any.dragons" }],
    ["knows a game with a dragon from playing one", "with a dragon", { more: "any.dragons" }],
    ["and playing one from a game that has it", "play as a dragon", { more: "lead.who.dragon" }],
    ["reads who somebody wants to be, and what it is", "i want to be a shark", { more: "lead.who.animal world.beings.sharks" }],
    ["knows a small game from a small hero", "tiny and short", { more: "shape.dense any.short_game" }],
    ["and leaves small what isn't the game", "my kids are small", { more: "good_for.with_children" }],
    ["knows that who dates monsters loves them", "dating, monsters", { more: "people.dating story.bonds.nonhuman_love world.beings.monsters" }],
    ["and that who slays dragons doesn't", "romance and dragon slaying", { more: "people.dating any.dragons fight.amount" }],
    ["turns down only what stands before the comma that nobody typed", "instead of fighting you cook", { more: "make.cooking", less: "fight.amount" }],
    ["knows the beat from beating somebody", "my grandma can beat me", { more: "good_for.first_game" }],
    ["takes a weapon that is none for what it is", "words as weapons", { more: "think.words" }],
  ])("%s", async (_, text, understood) => {
    expect(await read(text)).toEqual(understood);
  });
});

describe("sentences", async () => {
  const heard = await hear(sql, readSayings());

  test.each(["open", "blind"] as const)("of the %s part are understood as well as they were", (part) => {
    const { understood } = hearing(heardIn(heard, part));
    expect(understood, "More was understood. `npm run judged -- sayings` lists the open ones.").toBeGreaterThanOrEqual(limit.understood![part === "open" ? 0 : 1] - MOST_LOST);
  });
});

describe("the lists", () => {
  test("have a judgement for every question, and no question twice", () => {
    const judged = new Set(judgements.map(({ question }) => question));
    expect(questions.filter(({ id }) => !judged.has(id))).toHaveLength(0);
    expect(new Set(questions.map(({ id }) => id)).size).toBe(questions.length);
  });
});

describe("a grade", () => {
  test("is the middle of what the judges said, and a judge who doesn't know the game says nothing", () => {
    expect([settled([2, 3]), settled([0, 3, 1]), settled([null, 2]), settled([null, null])]).toEqual([2.5, 1, 2, null]);
  });

  test("agrees beyond chance only when judges tell games apart in the same way", () => {
    const pairs = (...grades: Judgement["grades"][]) => agreement(grades.map((own) => ({ question: "", slug: "", grades: own, reason: "" })));
    expect(pairs([0, 0], [1, 1], [2, 2], [3, 3]).beyondChance).toBe(1);
    expect(pairs([0, 0], [0, 3], [3, 0], [3, 3])).toEqual({ both: 4, same: 0.5, close: 0.5, beyondChance: 0 });
    expect(pairs([null, 3], [1, 2])).toMatchObject({ both: 1, same: 0, close: 1 });
  });
});
