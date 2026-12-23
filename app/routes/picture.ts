import { readPicture } from "../../core/pictures/address.ts";
import { PICTURE_HEADERS } from "../../core/pictures/index.ts";
import { TRY_AGAIN_AFTER } from "../crowd.server";
import { pictures } from "../pictures.server";
import type { Route } from "./+types/picture";

/** So long a browser remembers that there is none. */
const NONE = { "Cache-Control": "public, max-age=600" };

/** A cover or a wide picture that we don't have yet. The finished site hands out all others before anything gets here (`serve.ts`). */
export async function loader({ params }: Route.LoaderArgs) {
  const picture = readPicture(params.size, params.file);
  const found = picture ? await pictures.get(picture) : { is: "none" as const };
  if (found.is === "there") return new Response(new Uint8Array(found.bytes), { headers: { ...PICTURE_HEADERS, "Content-Type": "image/jpeg" } });
  if (found.is === "none") return new Response(null, { status: 404, headers: NONE });
  return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": String(TRY_AGAIN_AFTER) } });
}
