import { addChanges, applyChanges, type Changes, changesOf, clockIsBehind, hasChanges, type ListAnswer, NO_CHANGES, statesLeft, stepBetween, type Taken, withoutChanges } from "../../core/taste/changes.ts";
import { EMPTY_FORM, idsIn, opinionsIn, type TasteForm, withStates } from "../../core/taste/verdicts.ts";
import { type BrowserSteam, movingSteam, receivedSteam } from "../taste/imported.ts";
import type { Says } from "../taste/list.ts";
import type { Kept, Link } from "../taste/storage.ts";

const changedElsewhere = (now: Kept, answer: ListAnswer, sent: BrowserSteam) =>
  !!answer.steam && !sent.pending && answer.steam.revision !== now.steam?.revision;

export interface Received {
  next: Kept;
  says?: Says | "same";
  undo?: Taken;
  forgetSteam?: boolean;
}

/** Work out the new list only when somebody has an account. A reply
 * belongs to the visit that asked for it. Changes here since then stay. */
export function received(now: Kept, answer: ListAnswer, asked: Link, sent: Changes, sentSteam: BrowserSteam): Received | undefined {
  const { account, revision, form } = answer;
  const { link } = now;
  if (link?.is === "joining" && asked.is === "joining") return move(now, link, answer);
  if (link?.is !== "in" || asked.is !== "in" || link.account !== asked.account || account !== link.account || revision < link.revision) return;
  // An older version of the server has heard nothing about states. They wait for the next one.
  const heard = answer.states ? sent : { ...sent, states: [] };
  const states = hasStates(answer, asked, sent) ? revision : link.states;
  // Nothing new on either side, which is what most answers say.
  const steam = receivedSteam(now.steam, answer.steam, sentSteam);
  if (!answer.steam && !form && revision === link.revision && states === link.states && !hasChanges(heard)) return;
  const left = withoutChanges(link.waiting, heard);
  const waiting = form && !answer.states ? { ...left, states: statesLeft(left, now.form, form) } : left;
  const updated = form ? applyChanges(withNames(statesOf(answer, now.form), now.form), waiting) : now.form;
  return {
    next: { steam, form: updated, link: { ...link, revision, states, waiting } },
    says: "same", forgetSteam: changedElsewhere(now, answer, sentSteam),
  };
}

const games = (count: number) => `${count.toLocaleString("en")} ${count === 1 ? "game" : "games"}`;

/** Move a browser list into an account. Of two words about one game the newer one counts. */
function move({ form: here, steam: local }: Kept, { left, visit }: Extract<Link, { is: "joining" }>, answer: ListAnswer): Received {
  const steam = movingSteam(local, answer.steam);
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
  const hadNone = idsIn(before).size === 0 && Object.keys(before.traits).length === 0;
  const added = idsIn(step).size;
  const result = { next: { form: joined, link, steam }, forgetSteam: true };
  if (added === 0 && step.traits.length === 0) return result;
  if (hadNone) {
    return { ...result, says: { says: added === 1 ? "Your game is in your account now" : `Your ${games(added)} are in your account now`, undone: true } };
  }
  return { ...result, undo: step, says: { says: added > 0 ? `Added ${games(added)} from this browser` : "Added what you said in this browser" } };
}

/**
 * Whether the states here are those of this answer: it brought them, or it said
 * that there was nothing new. A word from an older page says nothing about
 * them, and the server may have ended one for it.
 */
const hasStates = ({ states, form, revision }: ListAnswer, asked: Extract<Link, { is: "in" }>, sent: Changes) =>
  states === true && (form !== undefined || revision === 0 || (asked.states === asked.revision && sent.games.every(({ opinion }) => opinion !== undefined)));

/** The list of an answer. One from an older version says nothing about states, so those stay that are known here. */
const statesOf = ({ form, states }: ListAnswer, here: TasteForm): Partial<TasteForm> => (form && !states ? withStates({ ...EMPTY_FORM, ...form }, here.states ?? []) : (form ?? {}));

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

/** The account doesn't keep the names of the games. This browser may know them. */
function withNames(form: Partial<TasteForm>, here: TasteForm): TasteForm {
  const names = new Map([...here.games, ...(here.states ?? [])].map(({ id, name }) => [id, name]));
  const named = <T extends { id: number }>(said: T): T => ({ ...said, ...(names.get(said.id) !== undefined && { name: names.get(said.id) }) });
  const { states, ...older } = form;
  return { ...EMPTY_FORM, ...older, games: (form.games ?? []).map(named), ...(states && { states: states.map(named) }) };
}
