import type { Decision, Judgement } from "../matching/matches.ts";

/** An item and a game that share an id, with what we need to judge whether they are the same. */
export interface ItemClaim {
  item: string;
  gameId: number;
  /** The main game this one is folded under, or the game itself. */
  mainGameId: number;
  /** Whether Wikidata calls the item a game. A series can carry the id of its first game. */
  isGame: boolean;
  /** Wikidata names the game's IGDB id. */
  byIgdb: boolean;
  /** Wikidata names a Steam app that is verified for the game. */
  bySteam: boolean;
  sameName: boolean;
  /** No name of the item is one of the game's, and they came out years apart. */
  looksDifferent: boolean;
  /** Another game, and no version of this one, has exactly the item's name and year, while this one doesn't. */
  hasNamesake: boolean;
  /** Wikidata names only ids of later versions, while this is the game with the item's name and year. */
  byVersion: boolean;
  /** Whether the game is one of its own rather than a port, remake or bundle. */
  isOriginal: boolean;
  /** Set when a person has decided. Rules never change that. */
  decidedByPerson: Decision | null;
}

/**
 * Judges all shared ids together, so that an item is one game and a game is one
 * item. An item often covers a game with its ports and re-releases and carries
 * the ids of all of them. Then the name decides, next the original wins over its
 * re-releases, and last the game that Steam's id confirms.
 */
export function settleItemClaims(claims: ItemClaim[]): Map<ItemClaim, Judgement> {
  const judged = new Map<ItemClaim, Judgement>();
  const byPerson = claims.filter((claim) => claim.decidedByPerson === "verified");
  const takenItems = new Set(byPerson.map((claim) => claim.item));
  const takenGames = new Set(byPerson.map((claim) => claim.gameId));

  const open = claims.filter((claim) => {
    if (claim.decidedByPerson) return false;
    if (takenItems.has(claim.item)) judged.set(claim, { decision: "rejected", reason: "A person gave this item to another game" });
    else if (takenGames.has(claim.gameId)) judged.set(claim, { decision: "rejected", reason: "A person gave this game another item" });
    else if (!claim.isGame) judged.set(claim, { decision: "candidate", reason: "Wikidata doesn't call this a game" });
    else return true;
    return false;
  });

  const chosen: ItemClaim[] = [];
  for (const own of Map.groupBy(open, (claim) => claim.item).values()) {
    const game = chooseGame(own);
    for (const claim of own) {
      if (claim === game && looksWrong(claim)) judged.set(claim, { decision: "candidate", reason: "One id, but another name and year" });
      else if (claim === game && belongsElsewhere(claim)) judged.set(claim, { decision: "candidate", reason: "Another game has exactly its name and year" });
      else if (claim === game) chosen.push(claim);
      else if (game) judged.set(claim, { decision: "rejected", reason: "The item is another game" });
      else judged.set(claim, { decision: "candidate", reason: "The item's ids lead to several games" });
    }
  }
  for (const rivals of Map.groupBy(chosen, (claim) => claim.gameId).values()) {
    const [winner, ...others] = narrow(rivals, [(claim) => claim.sameName, (claim) => claim.byIgdb, (claim) => claim.bySteam]);
    for (const claim of rivals) {
      if (others.length > 0) judged.set(claim, { decision: "candidate", reason: "Several items claim this game" });
      else if (claim === winner) judged.set(claim, { decision: "verified", reason: whyVerified(claim) });
      else judged.set(claim, { decision: "candidate", reason: "Another item fits this game better" });
    }
  }
  return judged;
}

/** The one game an item is about, or undefined when that stays open. */
function chooseGame(claims: ItemClaim[]): ItemClaim | undefined {
  const left = narrow(claims, [
    (claim) => claim.byIgdb,
    (claim) => claim.sameName,
    (claim) => claim.isOriginal,
    (claim) => claim.gameId === claim.mainGameId,
    (claim) => claim.bySteam,
  ]);
  if (left.length > 1) return undefined;
  const game = left[0]!;
  const onSteam = claims.filter((claim) => claim.bySteam);
  const idsAgree = onSteam.length === 0 || onSteam.some((claim) => claim.byIgdb || claim.mainGameId === game.mainGameId);
  // Either Steam sells another version, or one of the two ids is wrong. The name tells which.
  return idsAgree || game.sameName ? game : undefined;
}

/** One id alone can be a slip, or belong to another version. Two that agree are right, whatever the game was called before. */
function looksWrong(claim: ItemClaim): boolean {
  return claim.looksDifferent && !(claim.byIgdb && claim.bySteam);
}

/** A slip in one id again. For a version of a game even two ids don't help: people give an item the ids of what is on sale. */
function belongsElsewhere(claim: ItemClaim): boolean {
  return claim.hasNamesake && !(claim.byIgdb && claim.bySteam && claim.isOriginal);
}

/** Keeps those that pass each test in turn. A test that none passes is skipped. */
function narrow(claims: ItemClaim[], tests: ((claim: ItemClaim) => boolean)[]): ItemClaim[] {
  return tests.reduce((left, test) => {
    const passing = left.filter(test);
    return passing.length > 0 ? passing : left;
  }, claims);
}

function whyVerified(claim: ItemClaim): string {
  if (claim.byVersion) return "Wikidata names the id of a later version, and this game has the item's name and year";
  if (claim.byIgdb && claim.bySteam) return "Wikidata names its IGDB id and its Steam app";
  return claim.byIgdb ? "Wikidata names its IGDB id" : "Wikidata names its Steam app";
}
