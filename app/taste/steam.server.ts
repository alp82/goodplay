import { randomBytes } from "node:crypto";
import { FRESH_FOR, readSteamAnswer, steamAddress } from "../../core/accounts/index.ts";
import { readSecret } from "../../core/config.ts";
import { takeLibraryCall } from "../../core/steam/allowance.ts";
import { ownedGames } from "../../core/steam/client.ts";
import { type Library, matchLibrary, steamCatalog } from "../../core/steam/library.ts";
import { sql } from "../database.server";

export function canBringSteam() {
  try {
    return !!readSecret("STEAM_WEB_API_KEY");
  } catch {
    return false;
  }
}

// Only the public catalog is shared, never an answer.
let index: ReturnType<typeof steamCatalog> | undefined;
export async function bringSteam(id: string): Promise<Library> {
  const key = readSecret("STEAM_WEB_API_KEY");
  if (!(await takeLibraryCall())) return { status: "busy" };
  if (!index) {
    index = steamCatalog(sql);
    const forget = () => { index = undefined; };
    index.then(() => setTimeout(forget, FRESH_FOR).unref(), forget);
  }
  const [answer, catalog] = await Promise.all([ownedGames(id, key), index]);
  return matchLibrary(answer, catalog);
}

/** Short-lived, single-use tickets. Take before any await. The cookie never contains a Steam number. */
type Ticket = { state: string } | { id: string };
const waiting = new Map<string, { ticket: Ticket; origin: string; until: number; timer: NodeJS.Timeout }>();
const random = () => randomBytes(32).toString("hex");
const name = (origin: string) => origin.startsWith("https:") ? "__Host-goodplay.steam" : "goodplay.steam";
const address = (origin: string, state: string) => `${origin}/steam-games?state=${state}`;

function give(origin: string, headers: Headers, ticket?: Ticket) {
  const key = random();
  const life = !ticket ? 0 : "state" in ticket ? FRESH_FOR : 30_000;
  if (ticket) {
    const timer = setTimeout(() => waiting.delete(key), life).unref();
    waiting.set(key, { ticket, origin, until: Date.now() + life, timer });
  }
  headers.set("set-cookie", `${name(origin)}=${ticket ? key : ""}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${life / 1000}${origin.startsWith("https:") ? "; Secure" : ""}`);
}

function take(request: Request, origin: string, headers: Headers) {
  const prefix = name(origin) + "=";
  const key = request.headers.get("cookie")?.split(/;\s*/).find((item) => item.startsWith(prefix))?.slice(prefix.length);
  const found = key && waiting.get(key);
  if (!found || found.origin !== origin) return null;
  waiting.delete(key);
  clearTimeout(found.timer);
  give(origin, headers);
  return found.until > Date.now() ? found.ticket : null;
}

const tries = new Map<string, number>();
export function canAsk(network: string) {
  const count = tries.get(network) ?? 0;
  if (count >= 6 || waiting.size >= 4096 || tries.size >= 8192) return false;
  if (!count) setTimeout(() => tries.delete(network), FRESH_FOR).unref();
  tries.set(network, count + 1);
  return true;
}

export function visitSteam(origin: string, headers: Headers) {
  const state = random();
  give(origin, headers, { state });
  return { login: steamAddress(address(origin, state)) };
}

// A signed return address binds an answer to a single trip. Also reject the
// same OpenID nonce on a different trip, including one dated in the future.
const used = new Set<string>();
export async function returnFromSteam(request: Request, origin: string, headers: Headers) {
  const ticket = take(request, origin, headers);
  if (!ticket || !("state" in ticket)) return false;
  // Finish in time to redirect to the usual row before the page queue gives up.
  const answer = await readSteamAnswer(new URL(request.url).searchParams, address(origin, ticket.state), Date.now(), 6_000);
  if (!answer || used.has(answer.nonce)) return false;
  const { nonce } = answer;
  used.add(nonce);
  setTimeout(() => used.delete(nonce), 2 * FRESH_FOR).unref();
  give(origin, headers, { id: answer.steamId });
  return true;
}

export function finishSteam(request: Request, origin: string, headers: Headers) {
  const ticket = take(request, origin, headers);
  return ticket && "id" in ticket ? ticket.id : null;
}
