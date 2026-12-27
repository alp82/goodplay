import { LANGUAGE } from "../../core/language.ts";
import type { FeelAnswer } from "../feel/ideas.server.ts";
import { traitName } from "../feel/names.server.ts";
import { WORDS } from "../feel/words.ts";
import { titleCalled } from "../titles.server.ts";
import type { OwnGame, OwnMatch, Portrait, TasteWord, Why } from "../taste/answers.server.ts";
import type { AnswerTo, What } from "./questions.ts";

/**
 * The workers answer both languages, and call everything by its English name.
 * Here an answer gets the names of this page. English ones stay as they are.
 */
const inGerman: { [Name in What]?: (answer: AnswerTo<Name>) => AnswerTo<Name> | Promise<AnswerTo<Name>> } = {
  feel: feltAs,
  feelForMe: (answer) => answer && feltAs(answer),
  games: async (answer) => answer && { ...answer, portrait: portraitAs(answer.portrait), games: await Promise.all(answer.games.map(async (game): Promise<OwnGame> => ({ ...game, why: await whyAs(game.why) }))) },
  ask: (answer) => ({ ...answer, portrait: answer.portrait && portraitAs(answer.portrait) }),
  match: async (answer): Promise<OwnMatch | null> => answer && { ...answer, why: await whyAs(answer.why) },
};

export async function inOwnWords<Name extends What>(what: Name, answer: AnswerTo<Name>): Promise<AnswerTo<Name>> {
  const say = LANGUAGE === "de" ? (inGerman[what] as ((answer: AnswerTo<Name>) => AnswerTo<Name> | Promise<AnswerTo<Name>>) | undefined) : undefined;
  return say ? say(answer) : answer;
}

const named = <Trait extends { address: string; label: string }>(traits: Trait[]): Trait[] => traits.map((trait) => ({ ...trait, label: traitName(trait.address, trait.label) }));

function feltAs(answer: FeelAnswer): FeelAnswer {
  return {
    ...answer, more: named(answer.more), less: named(answer.less), never: named(answer.never),
    labels: Object.fromEntries(Object.entries(answer.labels).map(([address, label]) => [address, traitName(address, label)])),
    games: answer.games.map((game) => ({ ...game, reasons: named(game.reasons), lacks: named(game.lacks), unsure: named(game.unsure) })),
  };
}

const wordsAs = (words: TasteWord[]): TasteWord[] => words.map((word) => ({ ...word, text: traitName(word.key, word.text) }));
const portraitAs = (portrait: Portrait): Portrait => ({
  ...portrait, kinds: portrait.kinds.map((kind) => ({ ...kind, words: wordsAs(kind.words) })), against: wordsAs(portrait.against),
});

/** A reason comes without its address. What is called the same in English is called the same in German too. */
const BY_ENGLISH = new Map([
  ...[...WORDS.values()].map(({ en, text }) => [en, text] as const),
  // The only one with a degree that the sentence has no word for.
  ["suicide or self-harm", traitName("any.self_harm", "suicide or self-harm")] as const,
]);
const wordAs = (word: string): string => BY_ENGLISH.get(word) ?? word;
const whyAs = async (why: Why): Promise<Why> => ({
  ...why, shared: why.shared.map(wordAs),
  but: await Promise.all(why.but.map(async (one) => ({ word: wordAs(one.word), like: one.like && (await titleCalled(one.like)) }))),
});
