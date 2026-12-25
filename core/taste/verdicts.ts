/**
 * What somebody says about games, in the form in which their browser keeps it
 * and sends it along. Plain TypeScript, the same on the server and in the
 * browser.
 *
 * The server stores it only for somebody with an account, change by change:
 * see `changes.ts`. That is what the version and the times are for.
 */

/**
 * What somebody thinks of a game. Whoever has an opinion has played it.
 *
 * - loved: it is one of theirs
 * - fine: played, and nothing more
 * - no: played or tried, and it isn't for them
 */
export const OPINIONS = ["loved", "fine", "no"] as const;
export type Opinion = (typeof OPINIONS)[number];

/**
 * Where somebody is with a game. It says nothing about what they think of it.
 *
 * - want: not played yet, and they would like to. With an opinion: once more
 * - playing: right now
 * - finished: it has an end, and they have seen it
 * - stopped: they don't go on with it
 * - played: nothing more than that, as for a game without an end
 */
export const STATES = ["want", "playing", "finished", "stopped", "played"] as const;
export type PlayState = (typeof STATES)[number];

/** Everything that somebody can say about a game with one press. Of each kind one thing holds at a time. */
export type OwnWord = Opinion | PlayState;

/**
 * The one word about a game that older versions know: the opinion, or "want"
 * for a game that somebody wants to play and has no opinion about.
 */
export const VERDICTS = [...OPINIONS, "want"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What somebody corrected about a trait: they go for it, they don't care, or it puts them off. */
export const LEANINGS = ["for", "either", "against"] as const;
export type Leaning = (typeof LEANINGS)[number];

export interface Said {
  /** The game's number in the catalog, as in the address of its page. */
  id: number;
  /** So that the list still says something where the numbers of a catalog are others. The server never gets it. */
  name?: string;
  verdict: Verdict;
  /** When, in milliseconds since 1970, so that the newer of two wins. */
  at: number;
}
export type SaidState = Omit<Said, "verdict"> & { state: PlayState };

export const FORM_VERSION = 1;

/**
 * Everything somebody has said. The order is the one in which they said it.
 *
 * Opinions stand in `games` and states in `states`. "Want to play" was a
 * verdict before there were states, and pages, lists and servers from then
 * still go by that. So a game that somebody wants to play and has no opinion
 * about also stands in `games`, as "want". That is only a mark: `formOf` sets
 * it, and the state counts.
 */
export interface TasteForm {
  goodplay: "taste";
  version: typeof FORM_VERSION;
  games: Said[];
  /** Left out while there is none. */
  states?: SaidState[];
  /** By the address of the trait, such as "asks.grind". */
  traits: Record<string, Leaning>;
  /** When each trait was corrected, as far as that is known. */
  leant?: Record<string, number>;
}

export const EMPTY_FORM: TasteForm = { goodplay: "taste", version: FORM_VERSION, games: [], traits: {} };

/** Fewer loved games than this say nothing about a taste. */
export const ENOUGH_LOVED = 3;
/** More than anybody has played, and few enough that a page can send them. */
export const MOST_GAMES = 3000;
const LONGEST_NAME = 300;
export const MOST_TRAITS = 200;
const ADDRESS = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){1,2}$/;

/**
 * Reads a form that comes from outside: from the browser's storage or a request.
 * Entries that make no sense are left out, and null means that this isn't such
 * a form at all, or one from a later GoodPlay.
 */
export function readForm(from: unknown): TasteForm | null {
  if (!isRecord(from) || from.goodplay !== "taste" || from.version !== FORM_VERSION) return null;
  const games = readSaid(from.games, ({ verdict }) => isOneOf(VERDICTS, verdict) && { verdict });
  const traits = Object.entries(isRecord(from.traits) ? from.traits : {})
    .filter((entry): entry is [string, Leaning] => isTrait(entry[0]) && isOneOf(LEANINGS, entry[1]))
    .slice(0, MOST_TRAITS);
  const times = isRecord(from.leant) ? from.leant : {};
  const leant = traits.flatMap(([address]) => (isTime(times[address]) ? [[address, times[address]] as const] : []));
  return withStates({ ...EMPTY_FORM, games, traits: Object.fromEntries(traits), ...(leant.length > 0 && { leant: Object.fromEntries(leant) }) }, readStates(from.states));
}

export const readStates = (from: unknown): SaidState[] => readSaid(from, ({ state }) => isOneOf(STATES, state) && { state });

/** One entry for each game, the newest. */
function readSaid<Word extends object>(from: unknown, wordOf: (one: Record<string, unknown>) => Word | false): (Omit<Said, "verdict"> & Word)[] {
  const said = new Map<number, Omit<Said, "verdict"> & Word>();
  for (const one of Array.isArray(from) ? from : []) {
    const word = isRecord(one) && wordOf(one);
    if (!isRecord(one) || !word || !isId(one.id)) continue;
    const at = typeof one.at === "number" && Number.isFinite(one.at) && one.at > 0 ? Math.round(one.at) : 1;
    const before = said.get(one.id);
    if (before && before.at > at) continue;
    said.delete(one.id);
    said.set(one.id, { id: one.id, ...(typeof one.name === "string" && { name: one.name.slice(0, LONGEST_NAME) }), ...word, at });
  }
  return [...said.values()].slice(-MOST_GAMES);
}

/**
 * Puts states to a form that an older version may have written since. All it
 * can say about a state is "want", with a mark or by taking the mark away, and
 * an opinion of its own takes the place of the mark.
 */
export function withStates(form: TasteForm, known: SaidState[]): TasteForm {
  const { states: _, ...older } = form;
  const words = new Map(form.games.map((said) => [said.id, said]));
  const states = new Map(known.flatMap((said) => {
    const word = words.get(said.id);
    const isOver = said.state === "want" && (!word || (word.verdict !== "want" && word.at >= said.at));
    return isOver ? [] : [[said.id, said] as const];
  }));
  const games = form.games.filter(({ verdict, ...said }) => {
    if (verdict !== "want") return true;
    const before = states.get(said.id);
    if (before && before.state !== "want" && before.at >= said.at) return false;
    if (before?.state === "want") return true;
    states.delete(said.id);
    states.set(said.id, { ...said, state: "want" });
    return true;
  });
  return { ...older, games, ...(states.size > 0 && { states: [...states.values()] }) };
}

export const opinionsIn = ({ games }: Pick<TasteForm, "games">): (Said & { verdict: Opinion })[] => games.filter((said): said is Said & { verdict: Opinion } => said.verdict !== "want");

/** The same form with these opinions and states, and a mark where an older version needs one. */
export function formOf({ states: _, ...form }: TasteForm, opinions: Said[], states: SaidState[]): TasteForm {
  const about = new Map(opinions.map(({ id, at }) => [id, at]));
  // Whoever has an opinion has played it. Only who says so after that wants to play it once more.
  const stand = states.filter(({ id, state, at }) => state !== "want" || at > (about.get(id) ?? 0)).slice(-MOST_GAMES);
  const marks = stand.flatMap(({ state, ...said }): Said[] => (state === "want" && !about.has(said.id) ? [{ ...said, verdict: "want" }] : []));
  const games = marks.length > 0 ? inOrder([...opinions, ...marks]) : opinions;
  return { ...form, games: games.slice(-MOST_GAMES), ...(stand.length > 0 && { states: stand }) };
}

/** The same form with another opinion about one game, or without any. It ends "want to play", and changes no other state. */
export function say(form: TasteForm, { id, name }: { id: number; name: string }, opinion: Opinion | null, at: number): TasteForm {
  const others = opinionsIn(form).filter((said) => said.id !== id);
  const { states = [] } = form;
  if (opinion === null) return formOf(form, others, states);
  return formOf(form, [...others, { id, name, verdict: opinion, at }], states.filter((said) => said.id !== id || said.state !== "want"));
}

/** The same form with another state of one game, or without any. The opinion stays. */
export function sayState(form: TasteForm, { id, name }: { id: number; name: string }, state: PlayState | null, at: number): TasteForm {
  const { states = [] } = form;
  const [opinions, others] = [opinionsIn(form), states.filter((said) => said.id !== id)];
  if (state === null) return formOf(form, opinions, others);
  return formOf(form, opinions, [...others, { id, name, state, at: state === "want" ? afterOpinion(opinions.find((said) => said.id === id), at) : at }]);
}

/** The clock that an opinion came from can be ahead of this one, and still "want to play" was said after it. */
export const afterOpinion = (opinion: { at: number } | undefined, at: number) => Math.max(at, (opinion?.at ?? 0) + 1);

/** What somebody said about one game. */
export interface OwnWords {
  opinion?: Opinion | undefined;
  state?: PlayState | undefined;
}

/** Whether somebody has played a game. An opinion says so without a state. */
export const isPlayed = ({ opinion, state }: OwnWords): boolean => opinion !== undefined || (state !== undefined && state !== "want");

/** Every game that somebody has said something about, once. */
export const idsIn = ({ games, states = [] }: { games: { id: number }[]; states?: { id: number }[] }): Set<number> => new Set([...games, ...states].map(({ id }) => id));

/** The games that somebody has played, whatever they think of them. */
export const playedIn = (form: Pick<TasteForm, "games" | "states">): Set<number> =>
  new Set([...opinionsIn(form), ...(form.states ?? []).filter(({ state }) => isPlayed({ state }))].map(({ id }) => id));

/** The same form with another word about a trait. Null leaves it to what the games say. */
export function lean({ leant = {}, ...form }: TasteForm, address: string, leaning: Leaning | null, at?: number): TasteForm {
  const { [address]: _, ...others } = form.traits;
  const { [address]: __, ...times } = leant;
  if (leaning !== null && at !== undefined) times[address] = at;
  return { ...form, traits: leaning === null ? others : { ...others, [address]: leaning }, ...(Object.keys(times).length > 0 && { leant: times }) };
}

export const inOrder = <T extends { at: number }>(said: T[]): T[] => said.toSorted((a, b) => a.at - b.at);
export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const isTrait = (address: unknown): address is string => typeof address === "string" && address.length <= 200 && ADDRESS.test(address);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
export const isId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) < 1_000_000_000;
export const isOneOf = <T extends string>(all: readonly T[], value: unknown): value is T => typeof value === "string" && (all as readonly string[]).includes(value);
