/** IGDB's covers are 3:4. These are the widths we show them in, by IGDB's names for them. */
export const COVER_WIDTHS = { cover_big: 264, cover_big_2x: 528, "1080p": 810 } as const;
export type CoverSize = keyof typeof COVER_WIDTHS;
export const COVER_SIZES = Object.keys(COVER_WIDTHS) as CoverSize[];

/** A wide picture keeps its shape. The first is only its light, and the last exists only for pictures that have so many pixels. */
export const SCENE_SIZES = ["logo_med", "720p", "1080p", "1080p_2x"] as const;
export type SceneSize = (typeof SCENE_SIZES)[number];

export type PictureSize = CoverSize | SceneSize;
export const SIZES: PictureSize[] = [...new Set([...COVER_SIZES, ...SCENE_SIZES])];

/** A cover or a wide picture in one of its sizes. */
export interface Picture {
  size: PictureSize;
  id: string;
}

/** Where our own server has all pictures. */
export const PICTURES = "/pictures";

export const pictureAddress = (id: string, size: PictureSize): string => `${PICTURES}/${size}/${id}.jpg`;

/** The picture that an address means, or null for everything that no page of ours asks for. */
export function readPicture(size: string, file: string): Picture | null {
  const id = /^([a-z0-9]{1,40})\.jpg$/.exec(file)?.[1];
  return id && isSize(size) ? { size, id } : null;
}

const isSize = (size: string): size is PictureSize => (SIZES as string[]).includes(size);
