import { createHmac, randomBytes } from "node:crypto";
import { FRESH_FOR, readSteamAnswer, steamAddress } from "../../core/accounts/index.ts";
import { readSecret } from "../../core/config.ts";
import { inCommon } from "../../core/in-common.ts";
import { takeLibraryCall } from "../../core/steam/allowance.ts";
import { ownedGames } from "../../core/steam/client.ts";
import { type Library, matchLibrary, steamCatalog } from "../../core/steam/library.ts";
import { createCookie } from "react-router";
import { steamTripSecret } from "../account/accounts.server.ts";
import { pageCatalog, sql } from "../database.server";
import { ROOT } from "../../core/language.ts";

export function canBringSteam() {
  try {
    return !!readSecret("STEAM_WEB_API_KEY");
  } catch {
    return false;
  }
}

// Only the public catalog is shared, never an answer.
const known = inCommon("Steam catalog", (): { index?: ReturnType<typeof steamCatalog> | undefined } => ({}));
export async function bringSteam(id: string, network: string): Promise<Library> {
  const key = readSecret("STEAM_WEB_API_KEY");
  if (!mayCall(network) || !(await takeLibraryCall())) return { status: "busy" };
  if (!known.index) {
    known.index = steamCatalog(sql);
    const forget = () => { known.index = undefined; };
    known.index.then(() => setTimeout(forget, FRESH_FOR).unref(), forget);
  }
  const [answer, catalog] = await Promise.all([ownedGames(id, key), known.index]);
  return matchLibrary(answer, catalog);
}

const random = () => randomBytes(24).toString("hex");
const isTrip = (state: string) => /^[a-f0-9]{48}$/.test(state);
const address = (origin: string, state: string) => `${origin}${ROOT}/steam-games?state=${state}`;
const HANDOFF = 30_000;
const CALLS_PER_NETWORK = 8;
const HOUR = 3_600_000;

// The site has one import worker. Count actual calls too, including a return
// from a different network. Keep no address, even for these short windows.
const { salt, tries, used, waiting } = inCommon("Steam trips", () => ({
  salt: randomBytes(32),
  tries: new Map<string, number>(),
  // Consume synchronously before the next await. A nonce can be dated up to
  // five minutes ahead, so keep it until even that answer would be stale.
  used: new Set<string>(),
  // The Steam number never goes in a cookie. Only the worker that confirmed
  // the answer can serve this one POST, and only with the fresh browser proof.
  waiting: new Map<string, { id: string; until: number; timer: NodeJS.Timeout }>(),
}));
function within(network: string, window: string, limit: number, life: number) {
  const key = createHmac("sha256", salt).update(window + network).digest("hex");
  const count = tries.get(key) ?? 0;
  if (count >= limit || tries.size >= 8192) return false;
  if (!count) setTimeout(() => tries.delete(key), life).unref();
  tries.set(key, count + 1);
  return true;
}

export function canAsk(network: string) {
  return within(network, "start:", 6, FRESH_FOR);
}

function mayCall(network: string) {
  const now = Date.now();
  return within(network, `call:${Math.floor(now / HOUR)}:`, CALLS_PER_NETWORK, HOUR - now % HOUR);
}

// A distinct cookie per trip. The signed contents bind the public selector
// to this browser, origin and catalog even if the first server has gone.
function cookie(origin: string, state: string) {
  const secure = origin.startsWith("https:");
  return createCookie((secure ? "__Host-" : "") + "goodplay.steam." + state, {
    secrets: [steamTripSecret()], httpOnly: true, secure, sameSite: "lax", path: "/",
  });
}

export async function visitSteam(origin: string, headers: Headers) {
  const state = random();
  const proof = { state, origin, catalog: await pageCatalog(), until: Date.now() + FRESH_FOR };
  headers.set("set-cookie", await cookie(origin, state).serialize(proof, { maxAge: FRESH_FOR / 1000 }));
  return { login: steamAddress(address(origin, state)) };
}

function once(key: string) {
  if (used.has(key) || used.size >= 8192) return false;
  used.add(key);
  setTimeout(() => used.delete(key), 2 * FRESH_FOR).unref();
  return true;
}

export async function returnFromSteam(request: Request, origin: string, headers: Headers) {
  const params = new URL(request.url).searchParams;
  const state = params.get("state") ?? "";
  if (!isTrip(state)) return null;
  const trip = cookie(origin, state);
  const proof = await trip.parse(request.headers.get("cookie"));
  if (proof?.state !== state || proof.origin !== origin || !(proof.until > Date.now()) || !once(state)) return null;
  headers.set("set-cookie", await trip.serialize("", { maxAge: 0 }));
  if (proof.catalog !== await pageCatalog()) return null;
  const answer = await readSteamAnswer(params, address(origin, state), Date.now(), 6_000);
  if (!answer || !once(answer.nonce)) return null;
  const key = random();
  const claim = { state, origin, catalog: proof.catalog, key };
  headers.set("set-cookie", await trip.serialize(claim, { maxAge: HANDOFF / 1000 }));
  const timer = setTimeout(() => waiting.delete(key), HANDOFF).unref();
  waiting.set(key, { id: answer.steamId, until: Date.now() + HANDOFF, timer });
  return state;
}

export async function finishSteam(request: Request, origin: string, headers: Headers, state: string) {
  if (!isTrip(state)) return null;
  const trip = cookie(origin, state);
  const claim = await trip.parse(request.headers.get("cookie"));
  if (claim?.state !== state || claim.origin !== origin || claim.catalog !== await pageCatalog()) return null;
  const found = waiting.get(claim.key);
  if (!found) return null;
  waiting.delete(claim.key);
  clearTimeout(found.timer);
  headers.set("set-cookie", await trip.serialize("", { maxAge: 0 }));
  return found.until > Date.now() ? found.id : null;
}
