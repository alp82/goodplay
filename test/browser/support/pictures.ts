import { readPicture } from "../../../core/pictures/address.ts";

/** A cover or a wide picture in colors that follow from its address, so that the same game always has the same one. Null where our server has no picture either. */
export function pictureFor(address: string): string | null {
  const [size, file] = address.replace(/\?.*/, "").split("/").slice(-2);
  const id = readPicture(size!, file!)?.id;
  if (!id) return null;
  const number = [...id].reduce((sum, letter) => (sum * 31 + letter.codePointAt(0)!) % 360, 7);
  // The words on a page have to stand on a wide picture however bright it is.
  if (id.includes("scene")) return svg(1920, 620, `<rect width="1920" height="620" fill="#fff"/><circle cx="1400" cy="200" r="160" fill="hsl(${number} 80% 80%)"/>`);
  return svg(264, 352, `<rect width="264" height="352" fill="hsl(${number} 55% 34%)"/><circle cx="${70 + (number % 120)}" cy="${90 + (number % 170)}" r="${50 + (number % 50)}" fill="hsl(${(number + 60) % 360} 75% 62%)"/><path d="M0 300L264 ${200 + (number % 90)}V352H0z" fill="hsl(${(number + 200) % 360} 50% 22%)"/>`);
}

const svg = (width: number, height: number, inside: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${inside}</svg>`;
