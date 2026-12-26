import { isRealWidth } from "../../core/pictures/address.ts";
import { pictureOf } from "../charts/picture-of.ts";

/** A cover above both pages, as wide as its largest place. Of those pictures it takes the first one that is there: the large one comes only with the page, and until then the one that somebody pressed goes on. */
export function posterOf(images: (HTMLImageElement | null | undefined)[], wide: number): HTMLElement | null {
  const image = images.find((one) => one?.complete && isRealWidth(one.naturalWidth));
  if (!image) return null;
  const poster = Object.assign(document.createElement("div"), { className: "flying" });
  poster.setAttribute("aria-hidden", "true");
  poster.style.width = `${wide}px`;
  poster.append(pictureOf(image, wide));
  document.body.append(poster);
  return poster;
}
