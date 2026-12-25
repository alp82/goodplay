import { CHARTS } from "../charts/address.ts";
import { countWords } from "../charts/words.server.ts";
import type { Route } from "./+types/charts-words";

/** For each word of the planet of words how many games would be left, in the order of the planet. The panel of the line asks for it. */
export async function loader({ request, url }: Route.LoaderArgs) {
  const counts = await countWords(CHARTS.read(url.searchParams), request);
  if (!counts) return new Response(null, { status: 503, headers: { "Cache-Control": "no-store", "Retry-After": "30" } });
  return Response.json(counts, { headers: { "Cache-Control": "private, max-age=300" } });
}
