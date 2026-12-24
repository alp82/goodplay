import {
  EMPTY_FORM, isId, isOneOf, isRecord, isTrait, lean, type Leaning, LEANINGS, MOST_GAMES, MOST_TRAITS, type Said, type TasteForm, type Verdict, VERDICTS,
} from "./verdicts.ts";

/**
 * How one list is kept the same on several devices. A device sends what
 * somebody changed on it, and gets back the whole list when it has missed
 * something. Plain TypeScript, the same on the server and in the browser.
 *
 * Two times matter. `at` is when somebody said a word, which puts the list in
 * order. `changed` is when they last did something about it, taking back
 * included, and decides which of two words counts.
 */
interface Change {
  changed: number;
  /** The revision of the list that somebody had before them when they did it. */
  base: number;
}
export interface GameChange extends Change {
  id: number;
  /** Null takes the word back. */
  verdict: Verdict | null;
  at: number;
}
export interface TraitChange extends Change {
  trait: string;
  leaning: Leaning | null;
}
export interface Changes {
  /**
   * Everything that somebody had said is forgotten. It comes before all other
   * changes. No page says it any more, but a browser that hasn't been online
   * since then may still have it waiting.
   */
  forget: Change | null;
  games: GameChange[];
  traits: TraitChange[];
}

/**
 * So many words go in one question. A longer list goes in parts, one after the
 * other. A part is also small enough for a browser to send it while the page
 * is being closed, when it sends no more than 64 KB.
 */
export const MOST_AT_ONCE = 500;
/** What goes first of everything that is waiting. */
export function firstOf({ forget, games, traits }: Changes): Changes {
  const first = games.slice(0, MOST_AT_ONCE);
  return { forget, games: first, traits: traits.slice(0, MOST_AT_ONCE - first.length) };
}

export const NO_CHANGES: Changes = { forget: null, games: [], traits: [] };
export const hasChanges = ({ forget, games, traits }: Changes) => forget !== null || games.length > 0 || traits.length > 0;

/** What a device sends. */
export interface ListQuestion {
  /** Whose list the device believes to have. Null when somebody has only just signed in there. */
  account: string | null;
  /** The revision that it has. */
  since: number;
  changes: Changes;
  /** What its clock says, because clocks differ. */
  now: number;
}
/** What it gets. */
export interface ListAnswer {
  account: string;
  revision: number;
  /** What the server's clock says, so that a device with a wrong one still knows which of two words is newer. */
  now: number;
  /** Accounts that have become this one, for a device that has only just signed in and may still have changes for one of them. */
  joined?: string[];
  /** The whole list, only when the device has missed something. */
  form?: Pick<TasteForm, "games" | "traits" | "leant">;
}

/** A question takes its time on the way, which isn't the clock's fault. */
const ON_THE_WAY = 10_000;
/** So far one clock is behind another, or 0 when they say about the same. */
export const clockIsBehind = (theirs: number, ours: number) => (Math.abs(ours - theirs) < ON_THE_WAY ? 0 : ours - theirs);

/** What is different between two lists, as changes that somebody has just made. */
export function changesBetween(before: TasteForm, after: TasteForm, now: number, base: number): Changes {
  const [was, is] = [byId(before), byId(after)];
  const change = { changed: now, base };
  const games = [...is.values()].filter((said) => !isSameWord(was.get(said.id), said)).map(({ id, verdict, at }): GameChange => ({ id, verdict, at, ...change }));
  const gone = [...was.keys()].filter((id) => !is.has(id)).map((id): GameChange => ({ id, verdict: null, at: now, ...change }));
  const traits = [...new Set([...Object.keys(before.traits), ...Object.keys(after.traits)])]
    .filter((trait) => before.traits[trait] !== after.traits[trait])
    .map((trait): TraitChange => ({ trait, leaning: after.traits[trait] ?? null, ...change }));
  return { forget: null, games: [...gone, ...games], traits };
}

/** A whole list as changes, for somebody who signs in on a device that has one. Each counts from when it was said. */
export function changesOf(form: TasteForm): Changes {
  return {
    forget: null,
    games: form.games.map(({ id, verdict, at }) => ({ id, verdict, at, changed: at, base: 0 })),
    traits: Object.entries(form.traits).map(([trait, leaning]) => ({ trait, leaning, changed: form.leant?.[trait] ?? 1, base: 0 })),
  };
}

/** Both, one after the other. The later word about a game or a trait takes the place of the earlier one. */
export function addChanges(before: Changes, later: Changes): Changes {
  return { forget: before.forget, games: lastOfEach([...before.games, ...later.games], ({ id }) => id), traits: lastOfEach([...before.traits, ...later.traits], ({ trait }) => trait) };
}

const lastOfEach = <T, K>(all: T[], what: (one: T) => K): T[] => [...new Map(all.map((one) => [what(one), one])).values()];

/** What is still to be sent after these have arrived. Somebody may have changed their mind in between. */
export function withoutChanges(waiting: Changes, sent: Changes): Changes {
  const games = new Map(sent.games.map((change) => [change.id, change.changed]));
  const traits = new Map(sent.traits.map((change) => [change.trait, change.changed]));
  return {
    forget: waiting.forget && waiting.forget.changed === sent.forget?.changed ? null : waiting.forget,
    games: waiting.games.filter(({ id, changed }) => games.get(id) !== changed),
    traits: waiting.traits.filter(({ trait, changed }) => traits.get(trait) !== changed),
  };
}

/** The list with these changes on it. Names that this device knows stay. */
export function applyChanges(form: TasteForm, { forget, games, traits }: Changes): TasteForm {
  const names = new Map(form.games.map(({ id, name }) => [id, name]));
  let next = forget ? EMPTY_FORM : form;
  if (games.length > 0) {
    const changed = new Set(games.map(({ id }) => id));
    const said = games.flatMap(({ id, verdict, at }): Said[] => {
      const name = names.get(id);
      return verdict === null ? [] : [{ id, ...(name !== undefined && { name }), verdict, at }];
    });
    next = { ...next, games: inOrder([...next.games.filter(({ id }) => !changed.has(id)), ...said]).slice(-MOST_GAMES) };
  }
  for (const { trait, leaning, changed } of traits) next = lean(next, trait, leaning, changed);
  return next;
}

/** One step that somebody took, so that it can be taken back later, whatever else has happened to the list since. */
export interface Taken {
  games: { id: number; was: Said | undefined; is: Said | undefined }[];
  traits: { trait: string; was: Leaning | undefined; is: Leaning | undefined; wasAt: number | undefined }[];
}

export function stepBetween(before: TasteForm, after: TasteForm): Taken {
  const [was, is] = [byId(before), byId(after)];
  const ids = new Set([...was.keys(), ...is.keys()]);
  const traits = new Set([...Object.keys(before.traits), ...Object.keys(after.traits)]);
  return {
    games: [...ids].flatMap((id) => (isSameWord(was.get(id), is.get(id)) ? [] : [{ id, was: was.get(id), is: is.get(id) }])),
    traits: [...traits].flatMap((trait) => (before.traits[trait] === after.traits[trait] ? [] : [{ trait, was: before.traits[trait], is: after.traits[trait], wasAt: before.leant?.[trait] }])),
  };
}

/** The list without this step. What was said about the same game afterwards, such as on another device, stays. Null when nothing of the step is left. */
export function takeBack(form: TasteForm, step: Taken): TasteForm | null {
  const now = byId(form);
  const games = step.games.filter(({ id, is }) => isSameWord(now.get(id), is));
  const traits = step.traits.filter(({ trait, is }) => form.traits[trait] === is);
  if (games.length === 0 && traits.length === 0) return null;
  const ids = new Set(games.map(({ id }) => id));
  let next: TasteForm = { ...form, games: inOrder([...form.games.filter(({ id }) => !ids.has(id)), ...games.flatMap(({ was }) => was ?? [])]).slice(-MOST_GAMES) };
  for (const { trait, was, wasAt } of traits) next = lean(next, trait, was ?? null, wasAt);
  return next;
}

/** Reads changes that come from outside. Entries that make no sense are left out, and of two about the same thing the last one counts. */
export function readChanges(from: unknown): Changes | null {
  if (!isRecord(from)) return null;
  const list = (value: unknown, most: number) => (Array.isArray(value) ? value : []).slice(0, most).filter(isRecord);
  const isChange = ({ changed, base }: Record<string, unknown>) => isTime(changed) && isRevision(base);
  return {
    forget: isRecord(from.forget) && isChange(from.forget) ? { changed: from.forget.changed as number, base: from.forget.base as number } : null,
    // Words that were taken back can come on top of a full list.
    games: lastOfEach(list(from.games, 2 * MOST_GAMES).flatMap((one) =>
      isId(one.id) && (one.verdict === null || isOneOf(VERDICTS, one.verdict)) && isTime(one.at) && isChange(one)
        ? [{ id: one.id, verdict: one.verdict, at: one.at, changed: one.changed as number, base: one.base as number }] : []), ({ id }) => id),
    traits: lastOfEach(list(from.traits, 2 * MOST_TRAITS).flatMap((one) =>
      isTrait(one.trait) && (one.leaning === null || isOneOf(LEANINGS, one.leaning)) && isChange(one)
        ? [{ trait: one.trait, leaning: one.leaning, changed: one.changed as number, base: one.base as number }] : []), ({ trait }) => trait),
  };
}

/** The database counts no further than this. */
export const isRevision = (value: unknown): value is number => Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 31;

/** The last day that a date can say. */
const LAST = 8.64e15;
const isTime = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) <= LAST;
const byId = (form: TasteForm) => new Map(form.games.map((said) => [said.id, said]));
const inOrder = (games: Said[]) => games.toSorted((a, b) => a.at - b.at);
/** The time can differ, because the server corrects what a wrong clock said. */
const isSameWord = (one: Said | undefined, other: Said | undefined) => one?.verdict === other?.verdict;
