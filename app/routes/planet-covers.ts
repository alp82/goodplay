import { OTHER_MAP } from "../../core/planet/address.ts";
import { planet } from "../planet.server";
import { JSON_BYTES } from "../body.ts";
import { readJson } from "../read-json.server.ts";
import type { Route } from "./+types/planet-covers";

/** As many numbers as may come at once are smaller than this. */
const MOST_BYTES = JSON_BYTES["planet/covers"];

/** The covers of what somebody found, one by one. Which ones that are is no address, so it stands in no log. */
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") return refuse(405);
  const { map, tier, who } = ((await readJson(request, MOST_BYTES)) ?? {}) as { map?: unknown; tier?: unknown; who?: unknown };
  if (typeof map !== "string" || typeof tier !== "number" || !Array.isArray(who) || !who.every((index) => Number.isInteger(index))) return refuse(400);
  if (!(await planet.isNumberedLike(map))) return refuse(OTHER_MAP);
  const covers = await planet.covers({ map, tier, who: who as number[] });
  return covers ? new Response(new Uint8Array(covers), { headers: { ...KEPT_BY_NOBODY, "Content-Type": "application/octet-stream", "Cross-Origin-Resource-Policy": "same-origin" } }) : refuse(404);
}

export const loader = () => refuse(405);

const KEPT_BY_NOBODY = { "Cache-Control": "no-store" };
const refuse = (status: number) => new Response(null, { status, headers: KEPT_BY_NOBODY });
