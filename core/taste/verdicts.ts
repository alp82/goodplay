/**
 * What somebody says about games, in the form in which their browser keeps it
 * and sends it along. Plain TypeScript, the same on the server and in the
 * browser.
 *
 * The server stores it only for somebody with an account, change by change:
 * see `changes.ts`. That is what the version and the times are for.
 */

/**
 * - loved: it is one of theirs
 * - fine: played, and nothing more
 * - no: played or tried, and it isn't for them
 * - want: not played yet, and they would like to
 */
export const VERDICTS = ["loved", "fine", "no", "want"] as const;
export type Verdict = (typeof VERDICTS)[number];

/** What somebody corrected about a trait: they go for it, they don't care, or it puts them off. */
export const LEANINGS = ["for", "either", "against"] as const;
export type Leaning = (typeof LEANINGS)[number];

export interface Said {
  /** The game's number in the catalog, as in the address of its page. */
  id: number;
  /** So that somebody who opens their own file can read it. The server never gets it. */
  name?: string;
  verdict: Verdict;
  /** When, in milliseconds since 1970, so that the newer of two wins. */
  at: number;
}

export const FORM_VERSION = 1;

/** Everything somebody has said. The order is the one in which they said it. */
export interface TasteForm {
  goodplay: "taste";
  version: typeof FORM_VERSION;
  games: Said[];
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
 * Reads a form that comes from outside: from the browser's storage, a file or a
 * request. Entries that make no sense are left out, and null means that this
 * isn't such a form at all, or one from a later Goodplay.
 */
export function readForm(from: unknown): TasteForm | null {
  if (!isRecord(from) || from.goodplay !== "taste" || from.version !== FORM_VERSION) return null;
  const games = new Map<number, Said>();
  for (const one of Array.isArray(from.games) ? from.games : []) {
    if (!isRecord(one) || !isId(one.id) || !isOneOf(VERDICTS, one.verdict)) continue;
    const at = typeof one.at === "number" && Number.isFinite(one.at) && one.at > 0 ? Math.round(one.at) : 1;
    const before = games.get(one.id);
    if (before && before.at > at) continue;
    games.delete(one.id);
    games.set(one.id, { id: one.id, ...(typeof one.name === "string" && { name: one.name.slice(0, LONGEST_NAME) }), verdict: one.verdict, at });
  }
  const traits = Object.entries(isRecord(from.traits) ? from.traits : {})
    .filter((entry): entry is [string, Leaning] => isTrait(entry[0]) && isOneOf(LEANINGS, entry[1]))
    .slice(0, MOST_TRAITS);
  const times = isRecord(from.leant) ? from.leant : {};
  const leant = traits.flatMap(([address]) => (isTime(times[address]) ? [[address, times[address]] as const] : []));
  return { ...EMPTY_FORM, games: [...games.values()].slice(-MOST_GAMES), traits: Object.fromEntries(traits), ...(leant.length > 0 && { leant: Object.fromEntries(leant) }) };
}

/** Both together. Of two verdicts about one game the newer one counts. */
export function joinForms(one: TasteForm, other: TasteForm): TasteForm {
  const games = new Map<number, Said>();
  for (const said of [...one.games, ...other.games].toSorted((a, b) => a.at - b.at)) {
    games.delete(said.id);
    games.set(said.id, said);
  }
  return { ...EMPTY_FORM, games: [...games.values()].slice(-MOST_GAMES), traits: { ...one.traits, ...other.traits } };
}

/** The same form with another word about one game, or without any. */
export function say(form: TasteForm, { id, name }: { id: number; name: string }, verdict: Verdict | null, at: number): TasteForm {
  const others = form.games.filter((said) => said.id !== id);
  return { ...form, games: verdict === null ? others : [...others, { id, name, verdict, at }].slice(-MOST_GAMES) };
}

/** The same form with another word about a trait. Null leaves it to what the games say. */
export function lean({ leant = {}, ...form }: TasteForm, address: string, leaning: Leaning | null, at?: number): TasteForm {
  const { [address]: _, ...others } = form.traits;
  const { [address]: __, ...times } = leant;
  if (leaning !== null && at !== undefined) times[address] = at;
  return { ...form, traits: leaning === null ? others : { ...others, [address]: leaning }, ...(Object.keys(times).length > 0 && { leant: times }) };
}

export const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === "object" && value !== null && !Array.isArray(value);
export const isTrait = (address: unknown): address is string => typeof address === "string" && address.length <= 200 && ADDRESS.test(address);
const isTime = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;
export const isId = (value: unknown): value is number => Number.isInteger(value) && (value as number) > 0 && (value as number) < 1_000_000_000;
export const isOneOf = <T extends string>(all: readonly T[], value: unknown): value is T => typeof value === "string" && (all as readonly string[]).includes(value);
