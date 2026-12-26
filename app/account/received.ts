import { addChanges, applyChanges, type Changes, changesOf, clockIsBehind, hasChanges, type ListAnswer, NO_CHANGES, statesLeft, stepBetween, withoutChanges } from "../../core/taste/changes.ts";
import { EMPTY_FORM, idsIn, opinionsIn, type TasteForm, withStates } from "../../core/taste/verdicts.ts";
import { hasImports, type Imported, NO_STEAM, type SteamAnswer, uniteSteam } from "../../core/taste/imported.ts";
import { type BrowserSteam, newChange, type SteamChange, toSend } from "../taste/imported.ts";
import type { Joined } from "./steam-words.ts";
import type { Kept, Link } from "../taste/storage.ts";

export interface Received {
  next: Kept;
  joined?: Joined;
  /** The account's games from before a confirmed change that added some. */
  previous?: Imported[];
}

/** Work out the new list only when somebody has an account. A reply
 * belongs to the visit that asked for it. Changes here since then stay. */
export function received(now: Kept, answer: ListAnswer, asked: Link, sent: Changes, sentSteam?: SteamChange): Received | undefined {
  const { account, revision, form } = answer;
  const { link } = now;
  if (link?.is === "joining" && asked.is === "joining") return move(now, link, answer);
  if (link?.is !== "in" || !isFor(link, asked, account) || revision < link.revision) return;
  // An older version of the server has heard nothing about states. They wait for the next one.
  const heard = answer.states ? sent : { ...sent, states: [] };
  const states = hasStates(answer, asked, sent) ? revision : link.states;
  const { steam, previous } = receivedSteam(now.steam ?? NO_STEAM, answer.steam, sentSteam);
  // Nothing new on either side, which is what most answers say.
  const isKnown = !form && revision === link.revision && states === link.states;
  if (isKnown && steam === now.steam && !hasChanges(heard)) return;
  const left = withoutChanges(link.waiting, heard);
  const waiting = form && !answer.states ? { ...left, states: statesLeft(left, now.form, form) } : left;
  const updated = form ? applyChanges(withNames(statesOf(answer, now.form), now.form), waiting) : now.form;
  return { next: { steam, form: updated, link: { ...link, revision, states, waiting } }, ...(previous && { previous }) };
}

const isFor = (link: { account: string }, asked: Link, account: string): asked is Extract<Link, { is: "in" }> =>
  asked.is === "in" && link.account === asked.account && account === link.account;

/** What the account says about the games from Steam. Something else can have been pressed here while the question was travelling. */
function receivedSteam(here: BrowserSteam, there: SteamAnswer | undefined, sent?: SteamChange): { steam: BrowserSteam; previous?: Imported[] } {
  if (!there || there.revision < here.revision) return { steam: here };
  if (sent && there.written === sent.write) return confirmed(here, there, sent);
  const { change } = here;
  const account = { revision: there.revision, games: there.games };
  const isSame = there.revision === here.revision;
  // Only a look. What is on its way was decided with the older list, so it has to say that.
  if (!sent) return { steam: toSend(here) || isSame ? here : { ...account, ...(change && { change }) } };
  // Another tab can have heard already that this very change counted.
  if (change ? change.write !== sent.write : isSame) return { steam: here };
  // Removing what has changed since then would remove something that nobody has seen here.
  if (!change || !sent.games.length) return { steam: account };
  return { steam: { ...account, change: { ...sent, problem: there.problem ?? "changed" } } };
}

function confirmed(here: BrowserSteam, { revision, games, previous }: SteamAnswer, { write }: SteamChange): { steam: BrowserSteam; previous?: Imported[] } {
  const { change } = here;
  if (change && change.write !== write) return { steam: { revision, games, written: write, change } };
  // After a lost answer the list from before is still the one that is known here.
  const before = previous ?? (change && revision <= here.revision + 1 ? here.games : undefined);
  return { steam: { revision, games, written: write }, ...(before && { previous: before }) };
}

type Joining = Extract<Link, { is: "joining" }>;

/** The games of this browser stay here, beside those of the account, until it has confirmed them. */
function moveSteam({ games: here, left }: BrowserSteam, { account, steam: there = NO_STEAM, joined = [] }: ListAnswer): BrowserSteam {
  const now = { revision: there.revision, games: there.games };
  const change = here.length ? newChange("join", here) : undefined;
  const isSame = left?.account === account;
  // Another person's games are gone, just as their opinions.
  if (!left || !(isSame || joined.includes(left.account))) return { ...now, ...(change && { change }) };
  const { change: before } = left;
  const isInTime = isSame && left.revision === there.revision;
  const isDone = before.games.length ? hasImports(there.games, before.games) : !isInTime;
  if (isDone) return { ...now, ...(change && { change }) };
  const both = { ...before, games: uniteSteam(before.games, here) };
  return { ...now, change: isInTime ? both : { ...both, problem: "changed" } };
}

/** Move a browser list into an account. Of two words about one game the newer one counts. */
function move({ form: here, steam = NO_STEAM }: Kept, { left, visit }: Joining, answer: ListAnswer): Received {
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
  return { next: { form: joined, link, steam: moveSteam(steam, answer) }, joined: { hadNone, words: step } };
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
