import { describe, expect, test } from "vitest";
import { judgeSteamClaim, settleSteamClaims, type SteamClaim } from "../core/matching/steam.ts";

function claim(changes: Partial<SteamClaim> = {}): SteamClaim {
  return {
    id: 1, gameId: 1, mainGameId: changes.gameId ?? 1, appId: "620", url: "https://store.steampowered.com/app/620",
    platformType: "Operating_system", websites: [], decidedByPerson: null, ...changes,
  };
}

const settle = (...claims: SteamClaim[]) => {
  const settled = settleSteamClaims(claims);
  return claims.map((entry) => settled.get(entry.id)!.decision);
};

describe("a Steam id by itself", () => {
  test.each([
    ["a store link to the same app", {}, "verified"],
    ["a store link with a name and a query", { url: "https://store.steampowered.com/app/620/Portal_2/?l=german" }, "verified"],
    ["only the website list confirming it", { url: null, websites: ["https://store.steampowered.com/app/620/"] }, "verified"],
    ["nothing confirming it", { url: null }, "candidate"],
    ["a link to another app", { url: "https://store.steampowered.com/app/400" }, "candidate"],
    ["a longer number that begins the same", { url: "https://store.steampowered.com/app/6201" }, "candidate"],
    ["a console as its platform", { platformType: "Console" }, "candidate"],
    ["a package", { url: "https://store.steampowered.com/sub/7877/" }, "rejected"],
    ["a bundle", { url: "https://store.steampowered.com/bundle/234/" }, "rejected"],
    ["a uid that is no number", { appId: "sub/7877" }, "rejected"],
    ["a number too large for an app", { appId: "9999999999" }, "rejected"],
    ["zero", { appId: "0" }, "rejected"],
    ["a look-alike address", { url: "https://store.steampowered.com.example.org/app/620" }, "candidate"],
  ] satisfies [string, Partial<SteamClaim>, string][])("with %s", (_, changes, decision) => {
    expect(judgeSteamClaim(claim(changes)).decision).toBe(decision);
  });
});

describe("one app claimed by several games", () => {
  test("goes to the main game when the others are its editions", () => {
    expect(settle(claim({ id: 1, gameId: 5, mainGameId: 2 }), claim({ id: 2, gameId: 2 }))).toEqual(["rejected", "verified"]);
  });

  test("waits for a person when the games are unrelated", () => {
    expect(settle(claim({ id: 1, gameId: 1 }), claim({ id: 2, gameId: 2 }))).toEqual(["candidate", "candidate"]);
  });

  test("waits for a person when only editions claim it", () => {
    expect(settle(claim({ id: 1, gameId: 5, mainGameId: 2 }), claim({ id: 2, gameId: 6, mainGameId: 2 }))).toEqual([
      "candidate", "candidate",
    ]);
  });

  test("an unconfirmed claim doesn't stop a confirmed one", () => {
    expect(settle(claim({ id: 1, gameId: 1 }), claim({ id: 2, gameId: 2, url: null }))).toEqual(["verified", "candidate"]);
  });

  test("a person's choice wins over every rule", () => {
    const chosen = claim({ id: 1, gameId: 1, url: null, decidedByPerson: "verified" });
    expect(settle(chosen, claim({ id: 2, gameId: 2 }))[1]).toBe("rejected");
    const refused = claim({ id: 1, gameId: 1, decidedByPerson: "rejected" });
    expect(settle(refused, claim({ id: 2, gameId: 2 }))[1]).toBe("verified");
  });
});
