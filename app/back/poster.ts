import { isRealWidth } from "../../core/pictures/address.ts";
import { pictureOf } from "../charts/picture-of.ts";

/** A cover above both pages, as wide as its largest place. Of those pictures it takes the first one that is there: the large one comes only with the page, and until then the one that somebody pressed goes on. */
export function posterOf(images: (HTMLImageElement | null | undefined)[], wide: number): HTMLElement | null {
  const image = images.find((one) => one?.complete && isRealWidth(one.naturalWidth));
  if (!image) return null;
  const poster = Object.assign(document.createElement("div"), { className: "flying" });
  poster.setAttribute("aria-hidden", "true");
  poster.style.width = `${wide}px`;
  // A wall fills its frame. On a wide game page a square or landscape picture fits inside it instead.
  const ratio = image.naturalWidth / image.naturalHeight / (3 / 4);
  const crop = Math.max(ratio, 1 / ratio);
  if (crop > 1.015 && matchMedia("(min-width: 1200px)").matches) {
    const frame = Object.assign(document.createElement("div"), { className: "whole-cover" });
    frame.style.setProperty("--art", `url("${image.currentSrc}")`);
    frame.append(Object.assign(document.createElement("img"), { src: image.currentSrc, alt: "" }));
    poster.dataset.crop = String(crop);
    poster.append(frame);
  } else {
    poster.append(pictureOf(image, wide));
  }
  document.body.append(poster);
  return poster;
}

/** The picture opens out inside its frame at the same pace, even on turning round. */
export function reveal(poster: HTMLElement, from: number, to: number, timing: KeyframeAnimationOptions = {}): Animation[] {
  const picture = poster.querySelector(".whole-cover img");
  if (!picture) return [];
  const crop = Number(poster.dataset.crop);
  const frames = [from, to].map((p) => ({ transform: `scale(${crop + (1 - crop) * p})` }));
  return [picture.animate(frames, { ...timing, fill: "both" })];
}
