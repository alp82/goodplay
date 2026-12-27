/**
 * Finding a game by feel, for the pages. Loaders import from here. Components
 * import the reading and writing of links from `query.ts`, which runs in the
 * browser too, and types from anywhere.
 */
export { type Among, findAmong, findAmongFew, PLATFORM_NAMES } from "./among.ts";
export type { Aspect } from "./aspects.ts";
export { OTHER_WORDS } from "./other-words.ts";
export { pickTelling } from "./correlation.ts";
export type { FeelIdea } from "./ideas.ts";
export { type Degree, type FeelQuery, isEmptyFeelQuery, MOST_START_GAMES, MOST_WISHES, readFeelQuery, writeFeelQuery } from "./query.ts";
export { gamesThatAre } from "./meant.ts";
export { allByFeel, type FeelPage, type FeelReason, type FeelResult, findByFeel, MOST_RESULTS, readAllowed, type WishedAspect } from "./search.ts";
export { saysNothing } from "./vocabulary.ts";
export { type GermanReader, readGerman } from "./german.ts";
export { inEnglish, sentenceOf, understand, type Understood, type WishedFor } from "./understand.ts";
export { aspectsAt, findAspects, type FoundAspect, getAspects } from "./words.ts";
