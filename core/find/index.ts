/**
 * What somebody types on "All games" is read in two ways at once: games are
 * found that have it in their names, and those that are what it means. The
 * list below the planet and the planet itself get the same answer.
 */
export { type FoundPage, findWished, type Let } from "./find.ts";
export { readCompletions } from "./completions.ts";
export { type Completions } from "./complete.ts";
