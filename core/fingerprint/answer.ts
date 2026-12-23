import { type Fields, HIGHEST_SCORE, isFields, type Kind, SECTION, show, type Trait, type TraitList } from "./definition.ts";

export const KNOWS = ["well", "partly", "barely"] as const;
export type Knows = (typeof KNOWS)[number];
export type TraitValue = number | true | string[];

/**
 * What a writer said about a game, by address. A trait that is in neither was
 * judged as absent. Choices can be in both: those are certain, and the writer
 * can't judge the others.
 */
export interface Judgement {
  knows: Knows;
  traits: Record<string, TraitValue>;
  unknown: string[];
}

/** Choices that the list doesn't have, by address, as the writer worded them. */
export type LeftOut = Record<string, string[]>;

/** More invented choices than this say that the writer didn't work with the list. */
export const MOST_LEFT_OUT = 5;
const LONGEST_WORD = 60;

const KIND_OF_SECTION = new Map(Object.entries(SECTION).map(([kind, section]) => [section as string, kind as Kind]));
const KIND_NAME = { score: "a score", flag: "a flag", choices: "a list of choices" } satisfies Record<Kind, string>;

/**
 * Checks one answer against the list and names everything that is wrong with
 * it. Two answers that mean the same come out equal: written zeros and empty
 * choices are dropped, and a whole unknown group becomes its traits.
 *
 * A few invented choices don't cost the answer. They are left out and
 * returned beside it, because they show what the list lacks.
 */
export function checkAnswer(entry: Fields, list: TraitList): { judgement: Judgement | null; problems: string[]; leftOut: LeftOut } {
  const problems: string[] = [];
  const leftOut: LeftOut = {};
  const written = new Set<string>();
  const found = new Map<string, TraitValue>();

  for (const key of Object.keys(entry)) {
    if (!["game", "version", "knows", "unknown", ...KIND_OF_SECTION.keys()].includes(key)) problems.push(`${show(key)} doesn't belong in an answer.`);
  }
  if (!(KNOWS as readonly unknown[]).includes(entry.knows)) {
    problems.push(`"knows" must be well, partly or barely. It is ${show(entry.knows)}.`);
  }
  for (const [section, kind] of KIND_OF_SECTION) {
    const groups = entry[section];
    if (groups === undefined) continue;
    if (!isFields(groups)) {
      problems.push(`"${section}" must be an object of groups. It is ${show(groups)}.`);
      continue;
    }
    for (const [groupKey, values] of Object.entries(groups)) {
      if (!list.groups.some((group) => group.key === groupKey)) {
        problems.push(`${section}: there is no group ${show(groupKey)}.`);
        continue;
      }
      if (!isFields(values)) {
        problems.push(`${section}.${groupKey} must be an object of traits. It is ${show(values)}.`);
        continue;
      }
      for (const [key, value] of Object.entries(values)) {
        const trait = list.traits.get(`${groupKey}.${key}`);
        if (!trait) {
          problems.push(`${section}: there is no trait ${show(`${groupKey}.${key}`)}.`);
          continue;
        }
        written.add(trait.address);
        if (trait.kind !== kind) {
          problems.push(`${trait.address} is ${KIND_NAME[trait.kind]}, so it belongs in "${SECTION[trait.kind]}", not in "${section}".`);
          continue;
        }
        const checked = checkValue(trait, value);
        if (checked.invented) leftOut[trait.address] = checked.invented;
        if (checked.problem) problems.push(checked.problem);
        else if (checked.value !== null) found.set(trait.address, checked.value);
      }
    }
  }

  // Who only named choices that don't exist saw something there. That isn't "none of them".
  const unknown = new Set(Object.keys(leftOut).filter((address) => !found.has(address)));
  if (entry.unknown !== undefined && !Array.isArray(entry.unknown)) problems.push(`"unknown" must be a list of addresses. It is ${show(entry.unknown)}.`);
  for (const address of Array.isArray(entry.unknown) ? (entry.unknown as unknown[]) : []) {
    const group = typeof address === "string" && address.endsWith(".*") ? list.groups.find(({ key }) => key === address.slice(0, -2)) : null;
    const trait = typeof address === "string" ? list.traits.get(address) : null;
    // A whole group means the rest of it, beside what is written down.
    if (group) for (const member of group.traits.filter((one) => one.kind === "choices" || !written.has(one.address))) unknown.add(member.address);
    else if (!trait) problems.push(`unknown: there is no trait or group ${show(address)}.`);
    else if (trait.kind !== "choices" && written.has(trait.address)) problems.push(`${trait.address} has a value and is also in "unknown". Keep one of the two.`);
    else unknown.add(trait.address);
  }

  const invented = countLeftOut(leftOut);
  if (invented > MOST_LEFT_OUT) problems.push(`${invented} choices are not in the list. At most ${MOST_LEFT_OUT} are left out, and with more the answer is refused.`);
  // Whoever has to write the answer again should get these right too.
  if (problems.length > 0) return { judgement: null, problems: [...problems, ...describeLeftOut(leftOut)], leftOut };
  const inOrder = [...list.traits.keys()];
  return {
    judgement: {
      knows: entry.knows as Knows,
      traits: Object.fromEntries(inOrder.flatMap((address) => (found.has(address) ? [[address, found.get(address)!]] : []))),
      unknown: inOrder.filter((address) => unknown.has(address)),
    },
    problems,
    leftOut,
  };
}

export function countLeftOut(leftOut: LeftOut): number {
  return Object.values(leftOut).reduce((sum, words) => sum + words.length, 0);
}

export function describeLeftOut(leftOut: LeftOut): string[] {
  return Object.entries(leftOut).map(([address, words]) => `${address} has no choice ${words.map(show).join(", ")}.`);
}

/** The value to keep, or null for what counts as absent, and the choices that don't exist. */
function checkValue(trait: Trait, value: unknown): { value: TraitValue | null; problem?: string; invented?: string[] } {
  const wrong = (problem: string) => ({ value: null, problem: `${trait.address} ${problem}` });
  if (trait.kind === "score") {
    if (!Number.isInteger(value) || (value as number) < 0 || (value as number) > HIGHEST_SCORE) {
      return wrong(`must be a whole number from 0 to ${HIGHEST_SCORE}. It is ${show(value)}.`);
    }
    return { value: (value as number) || null };
  }
  if (trait.kind === "flag") {
    if (typeof value !== "boolean") return wrong(`must be true or false. It is ${show(value)}.`);
    return { value: value || null };
  }
  if (!Array.isArray(value)) return wrong(`must be a list of choices. It is ${show(value)}.`);
  const noWords = value.filter((choice) => typeof choice !== "string");
  if (noWords.length > 0) return wrong(`has no choice ${noWords.map(show).join(", ")}.`);
  const invented = new Set((value as string[]).filter((choice) => !trait.choices.some(({ key }) => key === choice)).map(cleanWord));
  const chosen = trait.choices.map(({ key }) => key).filter((key) => value.includes(key));
  return { value: chosen.length > 0 ? chosen : null, ...(invented.size > 0 ? { invented: [...invented] } : {}) };
}

/** Postgres can't store every character, and a whole sentence is no choice. */
function cleanWord(word: string): string {
  return [...word.replace(/\p{C}+/gu, " ").trim()].slice(0, LONGEST_WORD).join("");
}

export interface Entry {
  value: unknown;
  /** Where it stands in the file, for messages: "Entry 3" or "Line 3". */
  place: string;
  problems: string[];
}

/**
 * Reads a file with one answer, a JSON list of answers, or answers one after
 * the other. When something in it is broken, the answers around it are saved.
 */
export function readEntries(text: string): Entry[] {
  const whole = parse(text);
  if ("value" in whole) {
    const repeated = repeatedKeys(text);
    if (Array.isArray(whole.value) && whole.value.length === 0) return [{ value: undefined, place: "The file", problems: ["There is no answer in it."] }];
    if (!Array.isArray(whole.value)) return [{ value: whole.value, place: "The answer", problems: repeated.map(describeRepeated) }];
    return whole.value.map((value: unknown, index) => ({
      value,
      place: `Entry ${index + 1}`,
      problems: repeated.filter(([first]) => first === index).map((path) => describeRepeated(path.slice(1))),
    }));
  }
  const read = (json: string, place: string): Entry => {
    const one = parse(json);
    return "value" in one
      ? { value: one.value, place, problems: repeatedKeys(json).map(describeRepeated) }
      : { value: undefined, place, problems: [`This is not valid JSON: ${one.error}`] };
  };
  const isAnswer = (entry: Entry) => isFields(entry.value);
  // What has no brace can't be an answer: the brackets of a list, the fence of a code block, or a remark.
  // One answer per line, as itself or in a list.
  const lines = text.split("\n").map((line, index) => ({ json: line.trim().replace(/,$/, ""), place: `Line ${index + 1}` }));
  const byLine = lines.filter(({ json }) => json.includes("{")).map(({ json, place }) => read(json, place));
  if (byLine.some(isAnswer)) return byLine;
  const pieces = splitObjects(text).filter(({ json }) => json.includes("{")).map(({ json, line }) => read(json, `The part from line ${line}`));
  if (pieces.some(isAnswer)) return pieces;
  return [{ value: undefined, place: "The file", problems: [`This is not valid JSON: ${whole.error}`] }];
}

/** Cuts a text into its outermost objects and what stands between them. */
function splitObjects(text: string): { json: string; line: number }[] {
  const pieces: { json: string; line: number }[] = [];
  let depth = 0;
  let from = 0;
  const cut = (to: number) => {
    const json = text.slice(from, to).trim();
    if (json) pieces.push({ json, line: text.slice(0, from).split("\n").length + (/^\s*/.exec(text.slice(from, to))![0].split("\n").length - 1) });
    from = to;
  };
  for (const { 0: token, index } of text.matchAll(/"[^"\\\n]*(?:\\.[^"\\\n]*)*"|[{}]/g)) {
    if (token === "{") {
      if (depth === 0) cut(index);
      depth += 1;
    } else if (token === "}" && depth > 0) {
      depth -= 1;
      if (depth === 0) cut(index + 1);
    }
  }
  cut(text.length);
  return pieces;
}

function parse(text: string): { value: unknown } | { error: string } {
  try {
    return { value: JSON.parse(text.replace(/^\uFEFF/, "")) as unknown };
  } catch (error) {
    // The message quotes the text around the mistake, which can hold anything.
    return { error: JSON.stringify((error as Error).message).slice(1, -1).replaceAll(String.raw`\"`, `"`) };
  }
}

const describeRepeated = (path: (string | number)[]) => `${show(path.join("."))} is written twice, and only one of them would count.`;

/** `JSON.parse` silently keeps the last of two equal keys, so an answer that opens a group twice would lose half of it. */
function repeatedKeys(json: string): (string | number)[][] {
  const repeated: (string | number)[][] = [];
  const open: { keys: Set<string> | null; at: string | number }[] = [];
  const tokens = json.match(/"[^"\\]*(?:\\.[^"\\]*)*"|[{}[\]:,]/g) ?? [];
  for (const [index, token] of tokens.entries()) {
    const inside = open.at(-1);
    if (token === "{") open.push({ keys: new Set(), at: "" });
    else if (token === "[") open.push({ keys: null, at: 0 });
    else if (token === "}" || token === "]") open.pop();
    else if (token === ",") {
      if (typeof inside?.at === "number") inside.at += 1;
    } else if (token !== ":" && tokens[index + 1] === ":" && inside?.keys) {
      inside.at = JSON.parse(token) as string;
      if (inside.keys.has(inside.at)) repeated.push(open.map(({ at }) => at));
      inside.keys.add(inside.at);
    }
  }
  return repeated;
}
