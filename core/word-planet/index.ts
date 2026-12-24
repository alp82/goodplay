/**
 * The planet behind "Find by feel": which games stand on each of its words, and
 * in which order. `address.ts` is a door of its own, because the browser reads
 * the file, too, and `ordering.ts` for the thread that works all of it out.
 */
export { type OnWall, type ShownWords, type Told, WordPlanet } from "./keeper.ts";
export type { Order } from "./strength.ts";
