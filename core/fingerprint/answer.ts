import { type Fields, HIGHEST_SCORE, isFields, type Kind, SECTION, show, type Trait, type TraitList } from "./definition.ts";

export const KNOWS = ["well", "partly", "barely"] as const;
export type Knows = (typeof KNOWS)[number];
export type TraitValue = number | true | string[];

/** What a writer said about a game, by address. A trait that is in neither was judged as absent. */
export interface Judgement {
  knows: Knows;
  traits: Record<string, TraitValue>;
  unknown: string[];
}

const KIND_OF_SECTION = new Map(Object.entries(SECTION).map(([kind, section]) => [section as string, kind as Kind]));
const KIND_NAME = { score: "a score", flag: "a flag", choices: "a list of choices" } satisfies Record<Kind, string>;

/**
 * Checks one answer against the list and names everything that is wrong with
 * it. Two answers that mean the same come out equal: written zeros and empty
 * choices are dropped, and a whole unknown group becomes its traits.
 */
export function checkAnswer(entry: Fields, list: TraitList): { judgement: Judgement | null; problems: string[] } {
  const problems: string[] = [];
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
        if (checked.problem) problems.push(checked.problem);
        else if (checked.value !== null) found.set(trait.address, checked.value);
      }
    }
  }

  const unknown = new Set<string>();
  if (entry.unknown !== undefined && !Array.isArray(entry.unknown)) problems.push(`"unknown" must be a list of addresses. It is ${show(entry.unknown)}.`);
  for (const address of Array.isArray(entry.unknown) ? (entry.unknown as unknown[]) : []) {
    const group = typeof address === "string" && address.endsWith(".*") ? list.groups.find(({ key }) => key === address.slice(0, -2)) : null;
    const trait = typeof address === "string" ? list.traits.get(address) : null;
    if (group) for (const member of group.traits) unknown.add(member.address);
    else if (trait) unknown.add(trait.address);
    else problems.push(`unknown: there is no trait or group ${show(address)}.`);
  }
  for (const address of written) {
    if (unknown.has(address)) problems.push(`${address} has a value and is also in "unknown". Keep one of the two.`);
  }

  if (problems.length > 0) return { judgement: null, problems };
  const inOrder = [...list.traits.keys()];
  return {
    judgement: {
      knows: entry.knows as Knows,
      traits: Object.fromEntries(inOrder.flatMap((address) => (found.has(address) ? [[address, found.get(address)!]] : []))),
      unknown: inOrder.filter((address) => unknown.has(address)),
    },
    problems,
  };
}

/** The value to keep, or null for what counts as absent. */
function checkValue(trait: Trait, value: unknown): { value: TraitValue | null; problem?: string } {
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
  const unlisted = value.filter((choice) => !trait.choices.some(({ key }) => key === choice));
  if (unlisted.length > 0) return wrong(`has no choice ${unlisted.map(show).join(", ")}.`);
  const chosen = trait.choices.map(({ key }) => key).filter((key) => value.includes(key));
  return { value: chosen.length > 0 ? chosen : null };
}

export interface Entry {
  value: unknown;
  /** Where it stands in the file, for messages: "Entry 3" or "Line 3". */
  place: string;
  problems: string[];
}

/** Reads a file with one answer, a JSON list of answers, or one answer per line. */
export function readEntries(text: string): Entry[] {
  const whole = parse(text);
  if ("value" in whole) {
    const repeated = repeatedKeys(text);
    if (!Array.isArray(whole.value)) return [{ value: whole.value, place: "The answer", problems: repeated.map(describeRepeated) }];
    return whole.value.map((value: unknown, index) => ({
      value,
      place: `Entry ${index + 1}`,
      problems: repeated.filter(([first]) => first === index).map((path) => describeRepeated(path.slice(1))),
    }));
  }
  const lines = text.split("\n").map((line, index) => ({ line: line.trim(), number: index + 1 })).filter(({ line }) => line);
  if (lines.length > 1 && lines.some(({ line }) => { const one = parse(line); return "value" in one && isFields(one.value); })) {
    return lines.map(({ line, number }) => {
      const one = parse(line);
      const place = `Line ${number}`;
      return "value" in one
        ? { value: one.value, place, problems: repeatedKeys(line).map(describeRepeated) }
        : { value: undefined, place, problems: [`This is not valid JSON: ${one.error}`] };
    });
  }
  return [{ value: undefined, place: "The file", problems: [`This is not valid JSON: ${whole.error}`] }];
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
