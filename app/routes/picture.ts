import { readPicture } from "../../core/pictures/address.ts";
import { PICTURE_HEADERS } from "../../core/pictures/index.ts";
import { pictures } from "../pictures.server";
import type { Route } from "./+types/picture";

/**
 * A cover or a wide picture that we don't have yet. The finished site hands out
 * all others before anything gets here (`serve.ts`), and what doesn't come gets
 * its stand-in where everybody waits for their turn (`crowd.server.ts`).
 */
export async function loader({ params }: Route.LoaderArgs) {
  const picture = readPicture(params.size, params.file);
  const found = picture ? await pictures.get(picture) : { is: "none" as const };
  if (found.is === "there") return new Response(new Uint8Array(found.bytes), { headers: { ...PICTURE_HEADERS, "Content-Type": "image/jpeg" } });
  return new Response(null, { status: found.is === "none" ? 404 : 503 });
}
