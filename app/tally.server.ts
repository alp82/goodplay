import { inCommon } from "../core/in-common.ts";
import { Tally } from "../core/pictures/index.ts";

/** The pictures that didn't come. Whoever turns somebody away counts here too, without opening the folder with the pictures. */
export const tally = inCommon("tally", () => new Tally());
