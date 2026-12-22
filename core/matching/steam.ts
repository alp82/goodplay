export type Decision = "candidate" | "verified" | "rejected";

export interface Judgement {
  decision: Decision;
  reason: string;
}

/** IGDB's statement that a game is a certain app on Steam, with what we need to check it. */
export interface SteamClaim {
  id: number;
  gameId: number;
  /** The main game this one is folded under, or the game itself. */
  mainGameId: number;
  appId: string;
  /** The store link that came with the claim. */
  url: string | null;
  /** The kind of the claim's platform, such as "Console" or "Operating_system", when one is given. */
  platformType: string | null;
  /** Steam links among the game's websites. */
  websites: string[];
  /** Set when a person has decided. Rules never change that. */
  decidedByPerson: Decision | null;
}

const APP_URL = /^https?:\/\/(?:store\.steampowered\.com|(?:www\.)?steamcommunity\.com)\/app\/(\d+)(?:[/?#]|$)/i;
const OTHER_PRODUCT_URL = /^https?:\/\/store\.steampowered\.com\/(?:sub|bundle)\//i;
const LARGEST_APP_ID = 0xff_ff_ff_ff;

export function steamAppIdFromUrl(url: string): string | null {
  return APP_URL.exec(url)?.[1] ?? null;
}

/**
 * Judges a claim by itself. Verified needs a store link to the same app,
 * because the bare number could as well be a Steam package or bundle.
 */
export function judgeSteamClaim(claim: SteamClaim): Judgement {
  if (!/^[1-9]\d{0,9}$/.test(claim.appId) || Number(claim.appId) > LARGEST_APP_ID) {
    return { decision: "rejected", reason: "Not a Steam app id" };
  }
  if (claim.url && OTHER_PRODUCT_URL.test(claim.url)) {
    return { decision: "rejected", reason: "The link leads to a Steam package or bundle, not an app" };
  }
  const linked = claim.url ? steamAppIdFromUrl(claim.url) : null;
  if (linked && linked !== claim.appId) {
    return { decision: "candidate", reason: `The link leads to app ${linked}` };
  }
  if (claim.platformType && /console|arcade/i.test(claim.platformType)) {
    return { decision: "candidate", reason: "IGDB lists this Steam app for a console" };
  }
  if (linked) return { decision: "verified", reason: "The store link names the same app" };
  if (claim.websites.some((url) => steamAppIdFromUrl(url) === claim.appId)) {
    return { decision: "verified", reason: "The game's website list links the same app" };
  }
  return { decision: "candidate", reason: "No store link confirms the app" };
}

/**
 * Judges all claims on one app together. An app's reviews may count for one
 * game only, so when several claim it the main game wins over its own editions
 * and add-ons, and unrelated games all wait for a person.
 */
export function settleSteamClaims(claims: SteamClaim[]): Map<number, Judgement> {
  const judged = new Map(claims.map((claim) => [claim.id, judgeSteamClaim(claim)]));
  const chosen = claims.find((claim) => claim.decidedByPerson === "verified");
  if (chosen) {
    for (const claim of claims) {
      if (claim !== chosen && judged.get(claim.id)!.decision === "verified") {
        judged.set(claim.id, { decision: "rejected", reason: "A person gave this app to another game" });
      }
    }
    return judged;
  }

  const competing = claims.filter(
    (claim) => claim.decidedByPerson === null && judged.get(claim.id)!.decision === "verified",
  );
  if (competing.length < 2) return judged;
  const families = new Set(competing.map((claim) => claim.mainGameId));
  const main = competing.find((claim) => claim.gameId === claim.mainGameId);
  for (const claim of competing) {
    if (families.size > 1) {
      judged.set(claim.id, { decision: "candidate", reason: "Several unrelated games claim this app" });
    } else if (!main) {
      judged.set(claim.id, { decision: "candidate", reason: "Several editions claim this app" });
    } else if (claim !== main) {
      judged.set(claim.id, { decision: "rejected", reason: "The app belongs to the main game" });
    }
  }
  return judged;
}
