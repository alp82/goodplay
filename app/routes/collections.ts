import { Turns } from "../../core/accounts/index.ts";
import { exchange } from "../../core/accounts/collections.ts";
import { question } from "../../core/collection-sync.ts";
import { inCommon } from "../../core/in-common.ts";
import { logFailure } from "../../core/log.ts";
import { accountsFor, callerOf, isFromHere, own } from "../account/accounts.server";
import { sameCatalog, sql } from "../database.server";
import { JSON_BYTES } from "../body.ts";
import { readJson } from "../read-json.server";
import type { Route } from "./+types/collections";

const turns = inCommon("turns of lists", () => new Turns(Math.max(1, Math.floor(sql.options.max / 4))));
const refuse = (status: number) => new Response(null, { status, headers: own() });
export const loader = () => refuse(405);
export async function action({ request }: Route.ActionArgs) {
  const accounts = accountsFor(request);
  if (request.method !== "POST") return refuse(405);
  if (!accounts || !isFromHere(request, accounts)) return refuse(403);
  try {
    const caller = callerOf(request);
    const { somebody, headers } = await accounts.who(caller, { renew: true });
    if (!somebody) return refuse(401);
    const id = somebody.id;
    if (await accounts.takeCollections(id, caller.network)) return refuse(429);
    if (!(await sameCatalog(request))) return refuse(412);
    const raw = await readJson(request, JSON_BYTES["account/collections"]);
    const q = question(raw);
    if (!q) return refuse(400);
    if (q.account !== id) return refuse(409);
    return (
      (await turns.take(id, async () => {
        const result = await exchange(sql, id, q);
        return result ? Response.json(result, { headers: own(headers) }) : refuse(400);
      })) ?? refuse(429)
    );
  } catch (error) {
    logFailure("Saving lists", error);
    return refuse(500);
  }
}
