import { PANEL } from "../core/pictures/address.ts";

const bytesOf = (address: string) => Buffer.from(address.split(",")[1]!, "base64");
const [panel, nothing] = [bytesOf(PANEL), bytesOf("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAMAAAAECAYAAABLLYUHAAAADElEQVQI12NgIB0AAAA0AAGnfbGcAAAAAElFTkSuQmCC")];

/**
 * What a browser gets when a picture doesn't come. It draws a picture whatever
 * the answer's status is, and a torn one for an answer without any. Firefox
 * does so only with pixels, and not with an SVG. A cover looks like that of a
 * game without one, and a wide picture is just not there.
 */
export const standInFor = (size: string): Buffer<ArrayBuffer> => (size === "cover_big" || size === "cover_big_2x" ? panel : nothing);
