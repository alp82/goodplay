import type { IgdbGame } from "./shapes.ts";

/** What kind of picture a scene is, best first. */
export const SCENE_KINDS = ["key-art", "banner", "artwork", "screenshot"] as const;
export type SceneKind = (typeof SCENE_KINDS)[number];

/** The wide picture that a game's page stands in front of. */
export interface Scene {
  imageId: string;
  kind: SceneKind;
  width: number;
  height: number;
}

/**
 * IGDB's numbers for "Artwork" and "Key art without logo". The other types are
 * logos, covers, icons, key art with the logo on it, and concept art, which is
 * mostly a figure on white paper. IGDB is moving from `artwork_type` to
 * `image_type`, and these two have the same number in both.
 */
const [ARTWORK, KEY_ART] = [1, 2];

/** It is shown as wide as the window. With fewer pixels it would be a blur. */
const LEAST_WIDTH = 1280;
/** Narrower ones are posters. */
const NARROWEST = 1.5;
/** 1920 by 620 is what Steam's library shows on top of a game. Steam allows no words and no logo on it. */
const BANNER = { shape: 1920 / 620, width: 1920 };
/** IGDB serves no picture wider than this, so more pixels don't make one better. */
const ENOUGH_WIDTH = 1920;
/**
 * Any other "Artwork" can be anything. Of 72 games with one or two of them,
 * six in ten had a shop's picture with the game's logo on it. Of 36 games with
 * three or more it was two in ten, so only those are trusted.
 */
const LEAST_ARTWORKS = 3;

type Pictures = Pick<IgdbGame, "artworks" | "screenshots">;

/** The best wide picture of a game without a logo on it, or null when it has none that we'd trust. */
export function chooseScene({ artworks = [], screenshots = [] }: Pictures): Scene | null {
  const wide: Scene[] = [];
  const add = (kind: SceneKind, { image_id: imageId, width = 0, height = 0, animated }: NonNullable<Pictures["screenshots"]>[number]) => {
    if (imageId && !animated && width >= LEAST_WIDTH && width / height >= NARROWEST) wide.push({ imageId, kind, width, height });
  };
  for (const picture of artworks) {
    const type = picture.image_type ?? picture.artwork_type;
    if (type === KEY_ART) add("key-art", picture);
    else if (type === ARTWORK) add(isBanner(picture) ? "banner" : "artwork", picture);
  }
  for (const picture of screenshots) add("screenshot", picture);

  for (const kind of SCENE_KINDS) {
    const pictures = wide.filter((picture) => picture.kind === kind && !isStrip(picture));
    if (pictures.length === 0 || (kind === "artwork" && pictures.length < LEAST_ARTWORKS)) continue;
    return pictures.reduce((best, next) => (sharpness(next) > sharpness(best) ? next : best));
  }
  return null;
}

const sharpness = ({ width }: Scene) => Math.min(width, ENOUGH_WIDTH);

function isBanner({ width = 0, height = 0 }: { width?: number; height?: number }): boolean {
  return width >= BANNER.width && Math.abs(width / height - BANNER.shape) < 0.03;
}

/** Wider than any banner. Filling the window with it would show only a piece of it. */
function isStrip({ width, height }: Scene): boolean {
  return width / height > BANNER.shape + 0.03;
}
