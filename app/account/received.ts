import { applyChanges, type Changes, hasChanges, type ListAnswer, statesLeft, withoutChanges } from "../../core/taste/changes.ts";
import { EMPTY_FORM, type TasteForm, withStates } from "../../core/taste/verdicts.ts";
import { NO_STEAM, type SteamAnswer } from "../../core/taste/imported.ts";
import { type BrowserSteam, toSend } from "../taste/imported.ts";
import type { Kept, Link } from "../taste/storage.ts";

/** Work out the new list only when somebody has an account. A reply
 * belongs to the visit that asked for it. Changes here since then stay. */
export function received(now: Kept, answer: ListAnswer, asked: Link, sent: Changes, steam: BrowserSteam = seen(now.steam ?? NO_STEAM, answer.steam)): Kept | undefined {
  const { account, revision, form } = answer;
  const { link } = now;
  if (link?.is !== "in" || !isFor(link, asked, account) || revision < link.revision) return;
  // An older version of the server has heard nothing about states. They wait for the next one.
  const heard = answer.states ? sent : { ...sent, states: [] };
  const states = hasStates(answer, asked, sent) ? revision : link.states;
  // Nothing new on either side, which is what most answers say.
  const isKnown = !form && revision === link.revision && states === link.states;
  if (isKnown && steam === now.steam && !hasChanges(heard)) return;
  const left = withoutChanges(link.waiting, heard);
  const waiting = form && !answer.states ? { ...left, states: statesLeft(left, now.form, form) } : left;
  const updated = form ? applyChanges(withNames(statesOf(answer, now.form), now.form), waiting) : now.form;
  return { steam, form: updated, link: { ...link, revision, states, waiting } };
}

const isFor = (link: { account: string }, asked: Link, account: string): asked is Extract<Link, { is: "in" }> =>
  asked.is === "in" && link.account === asked.account && account === link.account;

/** What an account has from Steam, when nothing was sent. What waits here was decided with the older list, so it has to say that. */
function seen(here: BrowserSteam, there: SteamAnswer | undefined): BrowserSteam {
  if (!there || there.revision <= here.revision || toSend(here)) return here;
  const { change } = here;
  // Trying it again has to add from now on. It would replace what somebody brought elsewhere since.
  return { revision: there.revision, games: there.games, ...(change && { change: { ...change, problem: "changed" } }) };
}

/**
 * Whether the states here are those of this answer: it brought them, or it said
 * that there was nothing new. A word from an older page says nothing about
 * them, and the server may have ended one for it.
 */
const hasStates = ({ states, form, revision }: ListAnswer, asked: Extract<Link, { is: "in" }>, sent: Changes) =>
  states === true && (form !== undefined || revision === 0 || (asked.states === asked.revision && sent.games.every(({ opinion }) => opinion !== undefined)));

/** The list of an answer. One from an older version says nothing about states, so those stay that are known here. */
export const statesOf = ({ form, states }: ListAnswer, here: TasteForm): Partial<TasteForm> => (form && !states ? withStates({ ...EMPTY_FORM, ...form }, here.states ?? []) : (form ?? {}));

/** The account doesn't keep the names of the games. This browser may know them. */
export function withNames(form: Partial<TasteForm>, here: TasteForm): TasteForm {
  const names = new Map([...here.games, ...(here.states ?? [])].map(({ id, name }) => [id, name]));
  const named = <T extends { id: number }>(said: T): T => ({ ...said, ...(names.get(said.id) !== undefined && { name: names.get(said.id) }) });
  const { states, ...older } = form;
  return { ...EMPTY_FORM, ...older, games: (form.games ?? []).map(named), ...(states && { states: states.map(named) }) };
}
