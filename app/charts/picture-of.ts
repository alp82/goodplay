/** Painted at once from where it already hangs. Otherwise loaded. */
export function pictureOf(from: HTMLImageElement, wide: number): HTMLElement {
  if (!from.complete || from.naturalWidth === 0) return Object.assign(document.createElement("img"), { decoding: "sync", alt: "", src: from.currentSrc || from.src });
  const w = Math.min(from.naturalWidth, Math.ceil(wide * devicePixelRatio));
  const canvas = Object.assign(document.createElement("canvas"), { width: w, height: Math.round((w * 4) / 3) });
  const scale = Math.max(canvas.width / from.naturalWidth, canvas.height / from.naturalHeight);
  const [across, down] = [from.naturalWidth * scale, from.naturalHeight * scale];
  const pen = canvas.getContext("2d");
  if (pen) pen.imageSmoothingQuality = "high";
  pen?.drawImage(from, (canvas.width - across) / 2, (canvas.height - down) / 2, across, down);
  return canvas;
}
