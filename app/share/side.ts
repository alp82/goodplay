import type { Subject, One } from "./subject.ts";
import type { Canvas } from "./paint.ts";
import { type Art, artOf, H, hang, inBox, logo, type Said, saidOn, say, setIn, shade, sharedCover } from "./work.ts";

/** The same air on the left and below. Lower down X lays its title over the picture, so nothing of ours ends there. */
export const AIR = 90;
const [TOP, LOW] = [140, H - AIR];
/** The middle of what is shared, and of the row that leads away from it. */
export const CY = (TOP + LOW) / 2;
/** How wide a cover of the usual shape is on the left. Every other shape is made to fit it, so the wheel always stands at the same place. */
export const OWN = 2 * Math.round(((LOW - TOP) * 0.75) / 2);
const EYE = `<path d="M40 84c10 15 42 15 52 0M47 96l-5 9M66 101v11M85 96l5 9"/>`;
/** A cover at exactly the size of its seat. The small ones lie in the sheets of the planet, a larger one is asked for. */
export async function cut(one: One, w: number, h: number, { ground = "#33284f", eye = "#ffd79c", place = "#261d34" } = {}): Promise<Art> {
  if (one.is !== "cover") return artOf(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 132 176" preserveAspectRatio="none"><rect width="132" height="176" fill="${one.is === "asleep" ? ground : place}"/>${one.is === "asleep" ? `<g fill="none" stroke="${eye}" stroke-width="5.5" stroke-linecap="round">${EYE}</g>` : ""}</svg>`), w, h);
  const file = w > 132 ? (one.large ?? one.file) : one.file;
  return artOf(file, w, h, 0.5);
}

export interface Left { own: Art | null; said: Said | null }
/** What is shared, in a room as wide as a cover, or in letters in one of these rooms. A long word gets a wider one, and the wheel moves by whole covers. */
export async function leftOf(subject: Subject, rooms: number[], biggest = 176): Promise<Left & { room: number }> {
  const parts = saidOn(subject);
  const own = await sharedCover(subject, OWN, LOW - TOP);
  if (own) return { own, said: null, room: 0 };
  let best = { room: 0, said: null as Said | null, worth: 0 };
  for (const [room, wide] of rooms.entries()) {
    const said = setIn(parts, inBox(wide, 372), { biggest });
    // Letters of 135 are large enough, and below 100 every step hurts. The less is left of the wheel, the more each of its covers is worth.
    const less = wide - rooms[0]!;
    const worth = Math.min(said.size, 135) * (said.look.width ?? 125) - Math.max(0, 100 - said.size) * 60 - less * 5 - less * less * 0.026;
    if (worth > best.worth) best = { room, said, worth };
  }
  return { own: null, said: best.said, room: best.room };
}
/** The left side itself: it stands in front of everything. */
export async function layLeft(canvas: Canvas, { own, said }: Left): Promise<void> {
  if (own) {
    const x = AIR + own.w / 2;
    shade(canvas, x, CY + 14, own);
    hang(canvas, own, { x, y: CY, turn: 0 }, { round: 12, hair: 0.07 });
  } else if (said) await say(canvas, said, AIR, CY);
  await logo(canvas, AIR, 80, 40);
}
