import { type CSSProperties, useCallback, useState } from "react";

/** IGDB's covers are 3:4. These are the widths it serves them in. */
const WIDTHS = { cover_big: 264, cover_big_2x: 528, "1080p": 810 } as const;

type Size = keyof typeof WIDTHS;

export function coverAddress(imageId: string, size: Size = "cover_big"): string {
  return `https://images.igdb.com/igdb/image/upload/t_${size}/${imageId}.jpg`;
}

/** The largest picture of each cover that has arrived during this visit. Stays empty on the server. */
const arrived = new Map<string, Size>();

function remember(imageId: string, image: HTMLImageElement) {
  const size = (Object.keys(WIDTHS) as Size[]).find((name) => image.currentSrc.includes(`/t_${name}/`));
  const before = arrived.get(imageId);
  if (size && (!before || WIDTHS[size] > WIDTHS[before])) arrived.set(imageId, size);
}

export function hasArrived(imageId: string | null): boolean {
  return imageId !== null && arrived.has(imageId);
}

/**
 * The cover as a background, for its light and for the time until the real
 * picture is there. A picture that has arrived already costs nothing and
 * shows at once. Otherwise it is the smallest one.
 */
export function coverArt(imageId: string | null): CSSProperties | undefined {
  return imageId ? ({ "--art": `url(${coverAddress(imageId, arrived.get(imageId))})` } as CSSProperties) : undefined;
}

interface CoverProps {
  imageId: string | null;
  /** Stands in large letters where there is no picture. */
  name: string;
  /** How wide it is shown, as in the `sizes` of an image. */
  sizes: string;
  /** It is on the first screen, so it doesn't wait for scrolling. */
  first?: boolean;
}

/** A cover, or a panel with the game's initials when it has none or the picture doesn't load. */
export function Cover({ imageId, name, sizes, first = false }: CoverProps) {
  const [state, setState] = useState<"shown" | "waiting" | "failed">("shown");
  // The server can't know whether a picture is there already. Only one that isn't fades in.
  const check = useCallback(
    (image: HTMLImageElement | null) => {
      if (!image) return;
      if (!image.complete) setState((before) => (before === "shown" ? "waiting" : before));
      else if (image.naturalWidth === 0) setState("failed");
      else if (imageId) remember(imageId, image);
    },
    [imageId],
  );

  if (!imageId || state === "failed") {
    return (
      <span className="cover cover-missing">
        <span aria-hidden="true">{initials(name)}</span>
        <small>No cover</small>
      </span>
    );
  }
  return (
    <span className="cover">
      <img
        ref={check}
        data-state={state}
        src={coverAddress(imageId)}
        srcSet={Object.entries(WIDTHS)
          .map(([size, width]) => `${coverAddress(imageId, size as keyof typeof WIDTHS)} ${width}w`)
          .join(", ")}
        sizes={sizes}
        width={264}
        height={352}
        // The game's name stands right beside it.
        alt=""
        loading={first ? "eager" : "lazy"}
        decoding="async"
        onLoad={(event) => {
          remember(imageId, event.currentTarget);
          setState("shown");
        }}
        onError={() => setState("failed")}
      />
    </span>
  );
}

/** "The Legend of Zelda" gives LZ. Small words say nothing about a game. */
export function initials(name: string): string {
  const words = name.split(/[\s:\-–—/&.,'"()[\]!?]+/u).filter(Boolean);
  const telling = words.filter((word) => !/^(the|a|an|of|and|in|to|for|on)$/i.test(word));
  return (telling.length > 0 ? telling : words)
    .slice(0, 2)
    .map((word) => [...word][0]!.toUpperCase())
    .join("");
}
