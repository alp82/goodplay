import { Turns, exchange, publish, revoke, validAddress } from "../../core/accounts/index.ts";

import { isRecord } from "../../core/taste/verdicts.ts";
import { isKey, question } from "../../core/collection-sync.ts";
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
    if (await accounts.limits.takeAll(["collections from", caller.network], ["list of", id])) return refuse(429);
    if (!(await sameCatalog(request))) return refuse(412);
    const raw = await readJson(request, JSON_BYTES["account/collections"]);
    if (isRecord(raw) && (raw.action === "publish" || raw.action === "revoke")) {
      const { action: task, account, key, revision, token } = raw;
      if (account !== id || !isKey(key)) return refuse(409);
      if (task === "publish" && (await accounts.limits.takeAll(["published by", id], ["published from", caller.network]))) return refuse(429);
      return (
        (await turns.take(id, async () => {
          const ok =
            task === "publish"
              ? typeof revision === "number" &&
                Number.isSafeInteger(revision) &&
                revision > 0 &&
                revision < 2147483647 &&
                (await publish(sql, id, key, revision, raw.discover === true))
              : validAddress(token) && (await revoke(sql, id, key, token));
          return new Response(null, { status: ok ? 204 : 409, headers: own(headers) });
        })) ?? refuse(429)
      );
    }
    const q = question(raw);
    if (!q) return refuse(400);
    if (q.account !== id) return refuse(409);
    return (
      (await turns.take(id, async () => {
        const result = await exchange(
          sql,
          id,
          q,
          async (tx) =>
            !((await accounts.limits.take("published by", id, 1, tx)) || (await accounts.limits.take("published from", caller.network, 1, tx))),
        );
        if (result?.refused) return Response.json({ reason: result.refused }, { status: 400, headers: own(headers) });
        return result ? Response.json(result, { headers: own(headers) }) : refuse(400);
      })) ?? refuse(429)
    );
  } catch (error) {
    logFailure("Saving lists", error);
    return refuse(500);
  }
}
