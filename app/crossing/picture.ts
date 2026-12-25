/** What a canvas shows, as a canvas of its own. What a planet has drawn is gone after each picture, so it has to have drawn right before. */
export function pictureOf(canvas: HTMLCanvasElement): HTMLCanvasElement {
  const picture = Object.assign(document.createElement("canvas"), { width: canvas.width, height: canvas.height });
  picture.getContext("2d")?.drawImage(canvas, 0, 0);
  return picture;
}
