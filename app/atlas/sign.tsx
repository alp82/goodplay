import { useEffect, useRef } from "react";
import { INKS } from "../word-planet/effects/colors.ts";
import { FILES, SHEETS } from "../word-planet/effects/signs/art.ts";

const signs = new Map(
  Object.entries(SHEETS).flatMap(([name, s]) => s.groups.map((g) => [g, { s, url: FILES[`./${name}.webp`]! }] as const)),
);

// The wheel's two inks and white, applied to just the current cell on a tiny 2D canvas.
export function Sprite({ name, play = false }: { name: string; play?: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { s, url } = signs.get(name) ?? [...signs.values()][0]!;
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) return;
    const { w, h, cols, parts, order, fps } = s;
    const [a, b] = INKS[s.area];
    let ended = false,
      timer = 0;
    const img = new Image();
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let frame = parts.stay[0];
    const paint = () => {
      if (ended) return;
      const n = order[frame]!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(img, (n % cols) * w, Math.floor(n / cols) * h, w, h, 0, 0, w, h);
      const pixels = ctx.getImageData(0, 0, w, h),
        d = pixels.data;
      for (let i = 0; i < d.length; i += 4) {
        if (!d[i + 3]) continue;
        const r = d[i]!,
          g = d[i + 1]!,
          blue = d[i + 2]!,
          dark = (255 - Math.max(r, g, blue)) / 255;
        d[i] = a[0] * r + b[0] * g + blue + 23 * dark;
        d[i + 1] = a[1] * r + b[1] * g + blue + 17 * dark;
        d[i + 2] = a[2] * r + b[2] * g + blue + 31 * dark;
      }
      ctx.putImageData(pixels, 0, 0);
      if (!still && play && frame++ < parts.stay[1]) timer = window.setTimeout(paint, 1000 / fps);
    };
    img.onload = paint;
    img.src = url;
    return () => {
      ended = true;
      clearTimeout(timer);
    };
  }, [s, url, play]);
  return <canvas aria-hidden="true" ref={ref} width={s.w} height={s.h} />;
}

export function fly(from: DOMRect | undefined, dest: Element | null) {
  if (!dest || !from || !from.width || from.bottom < 0 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const to = dest.getBoundingClientRect();
  const x = from.left + from.width / 2 - to.left - to.width / 2;
  const y = from.top + from.height / 2 - to.top - to.height / 2;
  dest.animate(
    [
      { translate: x + "px " + y + "px", scale: String(from.height / to.height) },
      { translate: "0 0", scale: "1" },
    ],
    { duration: 380, easing: "cubic-bezier(.23,1,.32,1)" },
  );
}
