import { addChanges, applyChanges, type Changes, changesOf, clockIsBehind, type ListAnswer, NO_CHANGES, stepBetween, type Taken } from "../../core/taste/changes.ts";
import { hasImports, isSeen } from "../../core/taste/imported-apart.ts";
import { type Imported, NO_STEAM, uniteSteam } from "../../core/taste/imported.ts";
import { EMPTY_FORM, idsIn, opinionsIn } from "../../core/taste/verdicts.ts";
import type { BrowserSteam } from "../taste/imported.ts";
import type { Says } from "../taste/list.ts";
import { newChange } from "../taste/steam-steps.ts";
import type { Kept, Link } from "../taste/storage.ts";
import { statesOf, withNames } from "./received.ts";
import { games as inGames } from "./words.ts";

type Joining = Extract<Link, { is: "joining" }>;

/**
 * The games of this browser stay here, beside those of the account, until it
 * has confirmed them. What had waited since somebody's time was over goes on,
 * unless the account has changed since.
 */
function moveSteam({ games: here, left }: BrowserSteam, { account, steam: { revision, games } = NO_STEAM, joined = [] }: ListAnswer): BrowserSteam {
  const change = here.length > 0 && { change: newChange("join", here) };
  const isSame = left?.account === account;
  // Another person's games are gone, just as their opinions.
  if (!left || !(isSame || joined.includes(left.account))) return { revision, games, ...change };
  const { change: before } = left;
  const isInTime = isSame && left.revision === revision;
  // Without anything new it is still what they decided.
  if (before.seen && !here.length) return { revision, games, ...(stillHolds(before.seen, games) && { change: before }) };
  if (before.games.length ? hasImports(games, before.games) : !isInTime) return { revision, games, ...change };
  const { seen: _, ...waited } = before;
  const both = { ...waited, games: uniteSteam(before.games, here) };
  return { revision, games, change: isInTime ? both : { ...both, problem: "changed" } };
}

/** A decision about what the account keeps doesn't touch what came from elsewhere since. After a disconnect nothing comes back. */
export const stillHolds = (seen: Imported[], games: Imported[]) => games.length > 0 && isSeen(seen, games);

/** What a join makes of both lists. */
export interface Move {
  next: Kept;
  joined: Joined;
}

/** Move a browser list into an account. Of two words about one game the newer one counts. */
export function move({ form: here, steam: brought = NO_STEAM }: Kept, { left, visit }: Joining, answer: ListAnswer): Move {
  const { account, revision, now, joined: formerly = [] } = answer;
  const there = withNames(statesOf(answer, EMPTY_FORM), here);
  const behind = clockIsBehind(Date.now(), now);
  // For an older version of the server "want to play" is a word like the opinions, and takes their place.
  const words = new Map((answer.states ? opinionsIn(there) : there.games).map(({ id, at }) => [id, at]));
  const states = new Map(there.states?.map(({ id, at }) => [id, at]));
  const isNewer = (known: ReadonlyMap<number, number>) => ({ id, at }: { id: number; at: number }) => (known.get(id) ?? 0) < at + behind;
  const all = changesOf(here);
  // It has been decided here with the account's list at hand, so its revision is the base. That the
  // account was once emptied says nothing about games that it has never heard of.
  const newer: Changes = {
    ...all,
    games: all.games.filter(isNewer(words)).map((change) => ({ ...change, base: revision })),
    states: all.states.filter((change) => isNewer(states)(change) && (change.state !== "want" || isNewer(words)(change))).map((change) => ({ ...change, base: revision })),
    traits: all.traits.filter(({ trait, changed }) => !(trait in there.traits) || (there.leant?.[trait] ?? 0) < changed + behind).map((change) => ({ ...change, base: revision })),
  };
  // What they did here before their time was over, unless this is another account.
  const old = left?.account === account ? left.waiting : left && formerly.includes(left.account) ? inOtherList(left.waiting) : NO_CHANGES;
  const before = applyChanges(there, old);
  const joined = withNames(applyChanges(before, newer), here);
  const step = stepBetween(before, joined);
  const link: Link = { is: "in", ...(visit && { visit }), account, revision, states: answer.states ? revision : null, waiting: addChanges(old, newer) };
  const hadNone = idsIn(before).size === 0 && Object.keys(before.traits).length === 0 && !answer.steam?.games.length;
  return { next: { form: joined, link, steam: moveSteam(brought, answer) }, joined: { link, hadNone, words: step } };
}

/**
 * Changes to a list that has become part of another one. Its revisions mean
 * nothing there, so only the time decides. That everything was forgotten was
 * said about that list alone, and here it would take the other one along.
 */
function inOtherList(changes: Changes): Changes {
  const base = 0;
  return {
    forget: null,
    games: changes.games.map((change) => ({ ...change, base })),
    states: changes.states.map((change) => ({ ...change, base })),
    traits: changes.traits.map((change) => ({ ...change, base })),
  };
}

/** What this browser added to an account. It is said once the account has confirmed all that it takes. */
export interface Joined {
  link: Link;
  hadNone: boolean;
  words: Taken;
}

/** Your games says why some games from Steam aren't in the account. */
export const SEE_WHY = { to: "/for-you?show=rated", text: "See why" };

/** What to say about it, or null when nothing was added. `waits` says what the account hasn't taken. */
export function joinedText({ hadNone, words }: Joined, added: Imported[] = [], waits?: string): Says | null {
  const ids = idsIn(words);
  for (const [id] of added) ids.add(id);
  if (ids.size === 0 && words.traits.length === 0) return null;
  // There was nothing to join it with, so there is nothing to take back.
  const says = hadNone ? `${ids.size === 1 ? "Your game is" : `Your ${inGames(ids.size)} are`} in your account now` :
    ids.size > 0 ? `Added ${inGames(ids.size)} from this browser` : "Added what you said in this browser";
  return { says: waits ? `${says}. ${waits}.` : says, ...(hadNone && { undone: true }), ...(waits && { goesOn: SEE_WHY }) };
}
