import { type CSSProperties, useCallback } from "react";
import type { Scene as Picture } from "../../core/igdb/scene.ts";
import type { SceneSize } from "../../core/pictures/address.ts";
import { addressOf, useArriving } from "./arriving.ts";

/** IGDB's sizes keep the picture's shape. The largest exists only for pictures that have that many pixels. */
function sources({ imageId, width }: Pick<Picture, "imageId" | "width">): string {
  const sizes: [SceneSize, number][] = [["720p", 1280], ["1080p", 1920]];
  if (width > 1920) sizes.push(["1080p_2x", Math.min(width, 3840)]);
  return sizes.map(([size, pixels]) => `${addressOf(imageId, size)} ${Math.min(pixels, width)}w`).join(", ");
}

/** A phone shows a part of it, enlarged to the height of the scene. */
const SIZES = "(max-width: 760px) 640px, 100vw";

/**
 * The game's own wide art, behind the top of its page. A tiny copy of it is
 * the light that it throws into the room, and holds the place until it is there.
 */
export function Scene({ picture }: { picture: Picture }) {
  const choose = useCallback((imageId: string) => ({ sizes: SIZES, srcset: sources({ imageId, width: picture.width }), src: addressOf(imageId, "1080p") }), [picture.width]);
  const { state, on } = useArriving(picture.imageId, choose);
  return (
    <div className="scene" data-kind={picture.kind} style={{ "--art": `url(${addressOf(picture.imageId, "logo_med")})` } as CSSProperties} aria-hidden="true">
      <div className="scene-picture">
        {state !== "failed" && (
          <img
            data-state={state}
            src={addressOf(picture.imageId, "1080p")}
            srcSet={sources(picture)}
            sizes={SIZES}
            width={picture.width}
            height={picture.height}
            alt=""
            decoding="async"
            {...on}
          />
        )}
      </div>
    </div>
  );
}
