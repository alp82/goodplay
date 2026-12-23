/**
 * Finding a game by feel, for the pages. Loaders import from here. Components
 * import the reading and writing of links from `query.ts`, which runs in the
 * browser too, and types from anywhere.
 */
export type { Aspect } from "./aspects.ts";
export { getFeel, type FeltAspect, type GameFeel } from "./game.ts";
export type { FeelIdea } from "./ideas.ts";
export { type Degree, type FeelQuery, isEmptyFeelQuery, MOST_START_GAMES, MOST_WISHES, readFeelQuery, writeFeelQuery } from "./query.ts";
export { type FeelPage, type FeelReason, type FeelResult, findByFeel, type WishedAspect } from "./search.ts";
export { understand, type Understood, type WishedFor } from "./understand.ts";
export { findAspects, type FoundAspect, getAspects } from "./words.ts";
