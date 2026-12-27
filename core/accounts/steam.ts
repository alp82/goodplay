import { boundedText } from "../http.ts";

/**
 * "Sign in through Steam" is OpenID 2.0. Steam sends the browser back with an
 * answer in the address, which anybody could have written. So nothing in it
 * counts until Steam itself has confirmed it, and everything that Steam can't
 * know is checked here. Section numbers are those of the OpenID 2.0 standard.
 */
const STEAM = "https://steamcommunity.com/openid/login";
const NAMESPACE = "http://specs.openid.net/auth/2.0";
const ANYBODY = `${NAMESPACE}/identifier_select`;
/** What Steam says about somebody. It has to be exactly this, on exactly this server. */
const SOMEBODY = /^https:\/\/steamcommunity\.com\/openid\/id\/(\d{1,20})$/;
/** What the signature has to cover, or somebody could change it on the way. */
const HAS_TO_BE_SIGNED = ["op_endpoint", "claimed_id", "identity", "return_to", "response_nonce", "assoc_handle"];
const NONCE = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ)[\x21-\x7e]{0,235}$/;
/** So old, or so far in the future, may an answer be. Clocks differ a little. */
export const FRESH_FOR = 5 * 60_000;
const [LONGEST_ANSWER, PATIENCE] = [4096, 10_000];

/** Where to send somebody who wants to sign in with Steam. */
export function steamAddress(returnTo: string): string {
  const address = new URL(STEAM);
  address.search = new URLSearchParams({
    "openid.ns": NAMESPACE,
    "openid.mode": "checkid_setup",
    "openid.return_to": returnTo,
    "openid.realm": new URL(returnTo).origin,
    "openid.identity": ANYBODY,
    "openid.claimed_id": ANYBODY,
  }).toString();
  return address.href;
}

export interface SteamAnswer {
  steamId: string;
  /** Names this one answer. Whoever takes it has to make sure that it comes only once. */
  nonce: string;
}

/**
 * Who has signed in with Steam, or null when the answer isn't good for
 * anything. `returnTo` is the address that we sent along, with its state.
 */
export async function readSteamAnswer(answer: URLSearchParams, returnTo: string, now = Date.now(), patience = PATIENCE): Promise<SteamAnswer | null> {
  // A field that comes twice could mean one thing here and another at Steam.
  const names = [...answer.keys()].filter((name) => name.startsWith("openid."));
  if (new Set(names).size !== names.length) return null;
  const field = (name: string) => answer.get(`openid.${name}`) ?? "";

  if (field("ns") !== NAMESPACE || field("mode") !== "id_res" || field("op_endpoint") !== STEAM) return null;
  if (field("return_to") !== returnTo || !comesBackTo(returnTo, answer)) return null;
  const steamId = SOMEBODY.exec(field("claimed_id"))?.[1];
  if (!steamId || field("identity") !== field("claimed_id")) return null;
  const signed = new Set(field("signed").split(","));
  if (HAS_TO_BE_SIGNED.some((name) => !signed.has(name) || !field(name)) || !field("sig")) return null;
  const nonce = field("response_nonce");
  const written = Date.parse(NONCE.exec(nonce)?.[1] ?? "");
  if (!(Math.abs(now - written) <= FRESH_FOR)) return null;

  return (await steamConfirms(answer, names, patience)) ? { steamId, nonce } : null;
}

/** The address that somebody came back to has everything that ours had (11.1). */
function comesBackTo(returnTo: string, answer: URLSearchParams): boolean {
  return [...new URL(returnTo).searchParams].every(([name, value]) => answer.getAll(name).length === 1 && answer.get(name) === value);
}

/** Asks Steam whether it wrote this (11.4.2). The question goes to the address that we know, and never to one from the answer. */
async function steamConfirms(answer: URLSearchParams, names: string[], patience: number): Promise<boolean> {
  const question = new URLSearchParams(names.map((name) => [name, answer.get(name) ?? ""]));
  question.set("openid.mode", "check_authentication");
  const response = await fetch(STEAM, { method: "POST", body: question, redirect: "error", signal: AbortSignal.timeout(patience) });
  const text = await boundedText(response, LONGEST_ANSWER);
  if (!text) return false;
  const lines = new Map(text.split("\n").filter(Boolean).map((line) => [line.slice(0, line.indexOf(":")), line.slice(line.indexOf(":") + 1)]));
  return lines.get("ns") === NAMESPACE && lines.get("is_valid") === "true";
}
