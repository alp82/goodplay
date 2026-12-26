import type { SteamAnswer, SteamQuestion } from "./imported.ts";
import {
  afterOpinion, EMPTY_FORM, formOf, inOrder, isId, isOneOf, isRecord, isTrait, lean, type Leaning, LEANINGS, MOST_GAMES, MOST_TRAITS, opinionsIn, type Opinion, OPINIONS, type PlayState,
  type Said, type SaidState, STATES, type TasteForm, type Verdict, VERDICTS,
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
  /** The one word that older versions know. Null takes it back. */
  verdict: Verdict | null;
  /**
   * What was said about the opinion. "same" means nothing: only the mark for
   * "want to play" has changed, and `states` has the word itself. It is missing
   * when an older version said this. Then `verdict` stood for both things.
   */
  opinion?: Opinion | null | "same";
  at: number;
}
export interface StateChange extends Change {
  id: number;
  state: PlayState | null;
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
  states: StateChange[];
  traits: TraitChange[];
}

/**
 * So many words go in one question. A longer list goes in parts, one after the
 * other. A part is also small enough for a browser to send it while the page
 * is being closed, when it sends no more than 64 KB.
 */
export const MOST_AT_ONCE = 500;
/** What goes first of everything that is waiting. */
export function firstOf({ forget, games, states, traits }: Changes): Changes {
  const first = { games: games.slice(0, MOST_AT_ONCE), states: states.slice(0, Math.max(0, MOST_AT_ONCE - games.length)) };
  return { forget, ...first, traits: traits.slice(0, MOST_AT_ONCE - first.games.length - first.states.length) };
}

export const NO_CHANGES: Changes = { forget: null, games: [], states: [], traits: [] };
export const hasChanges = ({ forget, games, states, traits }: Changes) => forget !== null || games.length > 0 || states.length > 0 || traits.length > 0;

/** What a device sends. */
export interface ListQuestion {
  steam?: SteamQuestion;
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
  steam?: SteamAnswer;
  account: string;
  revision: number;
  /** What the server's clock says, so that a device with a wrong one still knows which of two words is newer. */
  now: number;
  /** Accounts that have become this one, for a device that has only just signed in and may still have changes for one of them. */
  joined?: string[];
  /** The whole list, only when the device has missed something. */
  form?: Pick<TasteForm, "games" | "states" | "traits" | "leant">;
  /** Missing in an answer from an older version, which has heard nothing about states. */
  states?: true;
}

/** A question takes its time on the way, which isn't the clock's fault. */
const ON_THE_WAY = 10_000;
/** So far one clock is behind another, or 0 when they say about the same. */
export const clockIsBehind = (theirs: number, ours: number) => (Math.abs(ours - theirs) < ON_THE_WAY ? 0 : ours - theirs);

/** What is different between two lists, as changes that somebody has just made. */
export function changesBetween(before: TasteForm, after: TasteForm, now: number, base: number): Changes {
  const [was, is] = [byId(before.games), byId(after.games)];
  const change = { changed: now, base };
  const games = [...new Set([...was.keys(), ...is.keys()])].flatMap((id): GameChange[] => {
    const [word, opinion] = [is.get(id), opinionOf(is.get(id))];
    if (word?.verdict === was.get(id)?.verdict) return [];
    return [{ id, verdict: word?.verdict ?? null, opinion: opinion === opinionOf(was.get(id)) ? "same" : opinion, at: word?.at ?? now, ...change }];
  });
  const [stood, stands] = [byId(before.states), byId(after.states)];
  const states = [...new Set([...stood.keys(), ...stands.keys()])].filter((id) => stood.get(id)?.state !== stands.get(id)?.state)
    .map((id): StateChange => ({ id, state: stands.get(id)?.state ?? null, at: stands.get(id)?.at ?? now, ...change }));
  const traits = [...new Set([...Object.keys(before.traits), ...Object.keys(after.traits)])]
    .filter((trait) => before.traits[trait] !== after.traits[trait])
    .map((trait): TraitChange => ({ trait, leaning: after.traits[trait] ?? null, ...change }));
  return { forget: null, games, states, traits };
}

/** A whole list as changes, for somebody who signs in on a device that has one. Each counts from when it was said. */
export function changesOf(form: TasteForm): Changes {
  return {
    forget: null,
    games: form.games.map(({ id, verdict, at }) => ({ id, verdict, opinion: verdict === "want" ? "same" : verdict, at, changed: at, base: 0 })),
    states: (form.states ?? []).map(({ id, state, at }) => ({ id, state, at, changed: at, base: 0 })),
    traits: Object.entries(form.traits).map(([trait, leaning]) => ({ trait, leaning, changed: form.leant?.[trait] ?? 1, base: 0 })),
  };
}

/** Both, one after the other. The later word about a game or a trait takes the place of the earlier one. */
export function addChanges(before: Changes, later: Changes): Changes {
  const earlier = byId(before.games);
  // Where only the mark has changed since, the opinion is still to be sent.
  const games = later.games.map((change) => {
    const first = earlier.get(change.id);
    return change.opinion === "same" && first ? { ...change, opinion: saysOf(first) } : change;
  });
  return {
    forget: before.forget, games: lastOfEach([...before.games, ...games], ({ id }) => id),
    states: lastOfEach([...before.states, ...later.states], ({ id }) => id), traits: lastOfEach([...before.traits, ...later.traits], ({ trait }) => trait),
  };
}

const lastOfEach = <T, K>(all: T[], what: (one: T) => K): T[] => [...new Map(all.map((one) => [what(one), one])).values()];

/** What is still to be sent after these have arrived. Somebody may have changed their mind in between. */
export function withoutChanges(waiting: Changes, sent: Changes): Changes {
  const [games, states] = [byId(sent.games), byId(sent.states)];
  const traits = new Map(sent.traits.map((change) => [change.trait, change.changed]));
  return {
    forget: waiting.forget && waiting.forget.changed === sent.forget?.changed ? null : waiting.forget,
    games: waiting.games.filter(({ id, changed }) => games.get(id)?.changed !== changed),
    states: waiting.states.filter(({ id, changed }) => states.get(id)?.changed !== changed),
    traits: waiting.traits.filter(({ trait, changed }) => traits.get(trait) !== changed),
  };
}

/**
 * What is still to be said about states after an older version of the server
 * has sent its list. All that it knows of them is "want to play": it has that
 * from the marks, so it is right about it, unless a mark is still on its way.
 */
export function statesLeft(waiting: Changes, before: TasteForm, { games }: Pick<TasteForm, "games">): StateChange[] {
  const [words, marks, opinions] = [byId(games), byId(waiting.games), byId<Said>(opinionsIn(before))];
  return waiting.states.filter(({ id, state, changed }) => {
    const word = words.get(id);
    if (marks.has(id)) return true;
    // Beside an opinion there never was a mark, so nobody has heard of it yet.
    if (state === "want") return word?.verdict !== "want" && opinions.has(id) && (word?.at ?? 0) <= changed;
    return word?.verdict !== "want" || word.at <= changed;
  });
}

export interface OpinionChange extends Change {
  id: number;
  opinion: Opinion | null;
  at: number;
  /** An older version said it. There an opinion took the place of "want to play", while newer ones say that as well. */
  isOld?: true;
}
/** `isMark` comes from an older version that took back the one word that it saw. It ends "want to play" where that was the word, and no other state. */
export type StateWord = StateChange & { isMark?: true };

/**
 * What changes say about each of the two things, by the game. An older version
 * said both with one word: its "want" took the place of an opinion.
 */
export function apart({ games, states }: Pick<Changes, "games" | "states">): { opinions: Map<number, OpinionChange>; states: Map<number, StateWord> } {
  const opinions = new Map<number, OpinionChange>();
  const words = new Map<number, StateWord>();
  for (const { verdict, ...change } of games) {
    const opinion = saysOf({ verdict, ...change });
    if (opinion !== "same") opinions.set(change.id, { ...change, opinion, ...(change.opinion === undefined && { isOld: true }) });
    if (change.opinion !== undefined) continue;
    if (verdict === "want") words.set(change.id, { ...change, state: verdict });
    if (verdict === null) words.set(change.id, { ...change, state: null, isMark: true });
  }
  for (const change of states) {
    const word = words.get(change.id);
    // What an older version took back was the opinion or "want to play". It never saw any other state.
    if (!word || word.changed <= change.changed || (word.isMark && change.state !== "want")) words.set(change.id, change);
  }
  return { opinions, states: words };
}

const saysOf = ({ verdict, opinion }: Pick<GameChange, "verdict" | "opinion">) => (opinion !== undefined ? opinion : verdict === "want" ? null : verdict);

/** The list with these changes on it. Names that this device knows stay. */
export function applyChanges(form: TasteForm, changes: Changes): TasteForm {
  let next = changes.forget ? EMPTY_FORM : form;
  if (changes.games.length > 0 || changes.states.length > 0) {
    const names = new Map([...form.games, ...(form.states ?? [])].flatMap(({ id, name }) => (name === undefined ? [] : [[id, name] as const])));
    next = withWords(next, apart(changes), (id) => (names.has(id) ? { id, name: names.get(id) } : { id }));
  }
  for (const { trait, leaning, changed } of changes.traits) next = lean(next, trait, leaning, changed);
  return next;
}

function withWords(form: TasteForm, said: ReturnType<typeof apart>, named: (id: number) => { id: number; name?: string | undefined }): TasteForm {
  const [opinions, states] = [byId<Said>(opinionsIn(form)), byId(form.states)];
  const isWanted = (id: number) => states.get(id)?.state === "want";
  const words = [...said.states.values()].filter(({ id, isMark }) => !isMark || (isWanted(id) && !opinions.has(id)));
  for (const { id, opinion, at, isOld } of said.opinions.values()) {
    opinions.delete(id);
    if (opinion === null) continue;
    opinions.set(id, { ...named(id), verdict: opinion, at } as Said);
    if (isOld && isWanted(id)) states.delete(id);
  }
  for (const { id, state, at, changed } of words) {
    const opinion = said.opinions.get(id);
    // Both are new here, and the opinion was the later one.
    if (state === "want" && opinion?.opinion && opinion.changed > changed) continue;
    states.delete(id);
    if (state !== null) states.set(id, { ...named(id), state, at: state === "want" ? afterOpinion(opinions.get(id), at) : at } as SaidState);
  }
  return formOf(form, inOrder([...opinions.values()]), inOrder([...states.values()]));
}

/** One step that somebody took, so that it can be taken back later, whatever else has happened to the list since. */
export interface Taken {
  games: { id: number; was: Said | undefined; is: Said | undefined }[];
  states: { id: number; was: SaidState | undefined; is: SaidState | undefined }[];
  traits: { trait: string; was: Leaning | undefined; is: Leaning | undefined; wasAt: number | undefined }[];
}

export function stepBetween(before: TasteForm, after: TasteForm): Taken {
  const traits = new Set([...Object.keys(before.traits), ...Object.keys(after.traits)]);
  return {
    games: different<Said>(opinionsIn(before), opinionsIn(after), isSameWord),
    states: different(before.states, after.states, isSameState),
    traits: [...traits].flatMap((trait) => (before.traits[trait] === after.traits[trait] ? [] : [{ trait, was: before.traits[trait], is: after.traits[trait], wasAt: before.leant?.[trait] }])),
  };
}

function different<T extends { id: number }>(before: T[] | undefined, after: T[] | undefined, isSame: (one: T | undefined, other: T | undefined) => boolean) {
  const [was, is] = [byId(before), byId(after)];
  return [...new Set([...was.keys(), ...is.keys()])].flatMap((id) => (isSame(was.get(id), is.get(id)) ? [] : [{ id, was: was.get(id), is: is.get(id) }]));
}

/** The list without this step. What was said about the same thing afterwards, such as on another device, stays. Null when nothing of the step is left. */
export function takeBack(form: TasteForm, step: Taken): TasteForm | null {
  const [opinions, states] = [without<Said>(opinionsIn(form), step.games, isSameWord), without(form.states ?? [], step.states, isSameState)];
  const traits = step.traits.filter(({ trait, is }) => form.traits[trait] === is);
  if (!opinions && !states && traits.length === 0) return null;
  let next = opinions || states ? formOf(form, opinions ?? opinionsIn(form), states ?? form.states ?? []) : form;
  for (const { trait, was, wasAt } of traits) next = lean(next, trait, was ?? null, wasAt);
  return next;
}

/** Null when nothing of these steps is left. */
function without<T extends { id: number; at: number }>(now: T[], steps: { id: number; was: T | undefined; is: T | undefined }[], isSame: (one: T | undefined, other: T | undefined) => boolean): T[] | null {
  const known = byId(now);
  const left = steps.filter(({ id, is }) => isSame(known.get(id), is));
  const ids = new Set(left.map(({ id }) => id));
  return left.length === 0 ? null : inOrder([...now.filter(({ id }) => !ids.has(id)), ...left.flatMap(({ was }) => was ?? [])]);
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
        ? [{ id: one.id, verdict: one.verdict, ...(isSaid(one.opinion) && { opinion: one.opinion }), at: one.at, changed: one.changed as number, base: one.base as number }] : []), ({ id }) => id),
    states: lastOfEach(list(from.states, 2 * MOST_GAMES).flatMap((one) =>
      isId(one.id) && (one.state === null || isOneOf(STATES, one.state)) && isTime(one.at) && isChange(one)
        ? [{ id: one.id, state: one.state, at: one.at, changed: one.changed as number, base: one.base as number }] : []), ({ id }) => id),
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
const isSaid = (opinion: unknown): opinion is Opinion | null | "same" => opinion === null || opinion === "same" || isOneOf(OPINIONS, opinion);
const byId = <T extends { id: number }>(said: T[] | undefined) => new Map(said?.map((one) => [one.id, one]));
const opinionOf = (said: Said | undefined): Opinion | null => (said && said.verdict !== "want" ? said.verdict : null);
/** The time can differ, because the server corrects what a wrong clock said. */
const isSameWord = (one: Said | undefined, other: Said | undefined) => one?.verdict === other?.verdict;
const isSameState = (one: SaidState | undefined, other: SaidState | undefined) => one?.state === other?.state;
