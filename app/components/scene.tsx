import { type CSSProperties, useCallback, useState } from "react";
import type { Scene as Picture } from "../../core/igdb/scene.ts";

const address = (imageId: string, size: string) => `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;

/** IGDB's sizes keep the picture's shape. The largest exists only for pictures that have that many pixels. */
function sources({ imageId, width }: Picture): string {
  const sizes: [string, number][] = [["720p", 1280], ["1080p", 1920]];
  if (width > 1920) sizes.push(["1080p_2x", Math.min(width, 3840)]);
  return sizes.map(([size, pixels]) => `${address(imageId, size)} ${Math.min(pixels, width)}w`).join(", ");
}

/**
 * The game's own wide art, behind the top of its page. A tiny copy of it is
 * the light that it throws into the room, and holds the place until it is there.
 */
export function Scene({ picture }: { picture: Picture }) {
  const [state, setState] = useState<"shown" | "waiting" | "failed">("shown");
  const check = useCallback((image: HTMLImageElement | null) => {
    if (image && !image.complete) setState("waiting");
    else if (image && image.naturalWidth === 0) setState("failed");
  }, []);
  return (
    <div className="scene" data-kind={picture.kind} style={{ "--art": `url(${address(picture.imageId, "logo_med")})` } as CSSProperties} aria-hidden="true">
      <div className="scene-picture">
        {state !== "failed" && (
          <img
            ref={check}
            data-state={state}
            src={address(picture.imageId, "1080p")}
            srcSet={sources(picture)}
            // A phone shows a part of it, enlarged to the height of the scene.
            sizes="(max-width: 760px) 640px, 100vw"
            width={picture.width}
            height={picture.height}
            alt=""
            decoding="async"
            onLoad={() => setState("shown")}
            onError={() => setState("failed")}
          />
        )}
      </div>
    </div>
  );
}
