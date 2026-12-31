import { publicList, validAddress, recordReport } from "../../core/accounts/index.ts";
import { isRecord } from "../../core/taste/verdicts.ts";
import { readOwner } from "../../core/config.ts";
import { accountsFor, callerOf, isFromHere, own, reportList } from "../account/accounts.server";
import { sql } from "../database.server";
import { JSON_BYTES } from "../body.ts";
import { readJson } from "../read-json.server";
import type { Route } from "./+types/report-list";

const answer = (status: number) => new Response(null, { status, headers: own() });
export const loader = () => answer(405);
export async function action({ request }: Route.ActionArgs) {
  if (request.method !== "POST") return answer(405);
  const accounts = accountsFor(request);
  if (!accounts || !isFromHere(request, accounts)) return answer(403);
  const raw = await readJson(request, JSON_BYTES["report-list"]);
  if (!isRecord(raw) || !validAddress(raw.token)) return answer(400);
  if (await accounts.limits.take("reported from", callerOf(request).network)) return answer(429);
  if (!(await publicList(sql, raw.token))) return answer(404);
  const owner = readOwner();
  if (!owner || !accounts.ways.mail) return answer(503);
  if (await accounts.limits.take("reported list", raw.token + callerOf(request).network)) return answer(202);
  if (await accounts.limits.take("reports of all", "")) return answer(429);
  if (!(await recordReport(sql, raw.token))) return answer(404);
  reportList(owner.mail, accounts.origin, raw.token);
  return answer(202);
}
