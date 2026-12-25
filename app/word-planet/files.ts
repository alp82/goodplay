import distance from "./letters-distance.webp";
import light from "./letters-light.webp";

/** The pictures of all letters, as `letters.mjs` makes them. */
export const INK_FILES = [distance, light] as const;

// Of a module that a tool makes up nobody can say what it exports.
// oxlint-disable-next-line import/default
export { default as WORKER_FILE } from "./paint/unpack.worker.ts?worker&url";
