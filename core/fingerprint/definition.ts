export type Kind = "score" | "flag" | "choices";

export interface Trait {
  /** `group.key`: how answers and tables refer to it. */
  address: string;
  group: string;
  label: string;
  /** The vector decides how alike two games are. Attributes are for searching and filtering. */
  part: "vector" | "attributes";
  kind: Kind;
  means: string;
  rubric: string | null;
  choices: { key: string; label: string }[];
}

/** A checked list of traits. */
export interface TraitList {
  version: string;
  groups: { key: string; label: string; traits: Trait[] }[];
  /** Every trait by its address, in the order of the list. */
  traits: Map<string, Trait>;
  /** What a score stands for, by the name of the rubric. */
  rubrics: Map<string, [score: number, meaning: string][]>;
}

export interface CheckedDefinition {
  list: TraitList | null;
  /** Why the list can't be used. */
  problems: string[];
  /** What is odd but does no harm. */
  notes: string[];
}

export const HIGHEST_SCORE = 10;

const KEY = /^[a-z][a-z0-9_]*$/;
const KINDS: readonly unknown[] = ["score", "flag", "choices"] satisfies Kind[];

/** Checks a parsed `definition.json` and names everything that is wrong with it. */
export function checkDefinition(value: unknown): CheckedDefinition {
  const problems: string[] = [];
  const notes: string[] = [];
  const traits = new Map<string, Trait>();
  const groups: TraitList["groups"] = [];
  const rubrics: TraitList["rubrics"] = new Map();

  const text = (owner: Fields, key: string, where: string): string => {
    const found = owner[key];
    if (typeof found === "string" && found.trim()) return found.trim();
    problems.push(`${where}: "${key}" must be a text.`);
    return "";
  };
  const items = (owner: Fields, key: string, where: string): Fields[] => {
    const found = owner[key];
    if (Array.isArray(found) && found.length > 0 && found.every(isFields)) return found;
    problems.push(`${where}: "${key}" must be a list of objects with at least one in it.`);
    return [];
  };
  const uniqueKey = (owner: Fields, taken: Set<string>, where: string): string => {
    const key = typeof owner.key === "string" ? owner.key : "";
    if (!KEY.test(key)) problems.push(`${where}: "key" must be lower case letters, digits and _, and begin with a letter. It is ${show(owner.key)}.`);
    else if (taken.has(key)) problems.push(`${where}: the key "${key}" is used twice.`);
    taken.add(key);
    return key;
  };
  const noteExtras = (owner: Fields, known: string[], where: string) => {
    for (const key of Object.keys(owner)) {
      if (!known.includes(key)) notes.push(`${where}: ${show(key)} is not part of the format. It is kept but has no effect.`);
    }
  };

  if (!isFields(value)) return { list: null, problems: ["The file must hold one JSON object."], notes };
  noteExtras(value, ["version", "groups", "rubrics"], "The list");
  const version = text(value, "version", "The list");
  if (/\s/.test(version)) problems.push(`The list: "version" must not contain spaces.`);

  if (value.rubrics !== undefined && !isFields(value.rubrics)) problems.push(`The list: "rubrics" must be an object.`);
  for (const [name, steps] of Object.entries(isFields(value.rubrics) ? value.rubrics : {})) {
    const where = `Rubric ${show(name)}`;
    if (!isFields(steps) || Object.keys(steps).length === 0) {
      problems.push(`${where} must be an object with a text for some of the scores.`);
      continue;
    }
    const meanings = Object.entries(steps).flatMap(([score, meaning]): [number, string][] => {
      if (!/^\d+$/.test(score) || Number(score) > HIGHEST_SCORE) problems.push(`${where}: ${show(score)} is not a score from 0 to ${HIGHEST_SCORE}.`);
      else if (typeof meaning !== "string" || !meaning.trim()) problems.push(`${where}: the meaning of ${score} must be a text.`);
      else return [[Number(score), meaning.trim()]];
      return [];
    });
    rubrics.set(name, meanings.toSorted(([a], [b]) => a - b));
  }

  const groupKeys = new Set<string>();
  for (const [index, group] of items(value, "groups", "The list").entries()) {
    const groupKey = uniqueKey(group, groupKeys, `Group ${index + 1}`);
    const groupName = groupKey || `Group ${index + 1}`;
    noteExtras(group, ["key", "label", "traits"], groupName);
    const inGroup: Trait[] = [];
    const traitKeys = new Set<string>();
    for (const [position, trait] of items(group, "traits", groupName).entries()) {
      const key = uniqueKey(trait, traitKeys, `${groupName}, trait ${position + 1}`);
      const address = `${groupKey}.${key}`;
      const { kind, part } = trait;
      if (!KINDS.includes(kind)) problems.push(`${address}: "kind" must be score, flag or choices. It is ${show(kind)}.`);
      if (part !== "vector" && part !== "attributes") problems.push(`${address}: "part" must be vector or attributes. It is ${show(part)}.`);
      if (part === "vector" && kind !== "score") problems.push(`${address}: the vector holds only scores, so this belongs to the attributes.`);
      noteExtras(trait, ["key", "label", "part", "kind", "means", ...(kind === "score" ? ["rubric"] : []), ...(kind === "choices" ? ["choices"] : [])], address);
      if (kind === "score") {
        if (trait.rubric === undefined) notes.push(`${address}: it has no rubric, so writers only have its meaning to go by.`);
        else if (typeof trait.rubric !== "string" || !rubrics.has(trait.rubric)) problems.push(`${address}: there is no rubric ${show(trait.rubric)}.`);
      }
      const choiceKeys = new Set<string>();
      const choices = (kind === "choices" ? items(trait, "choices", address) : []).map((choice, place) => {
        const where = `${address}, choice ${place + 1}`;
        noteExtras(choice, ["key", "label", "means"], where);
        return { key: uniqueKey(choice, choiceKeys, where), label: text(choice, "label", where) };
      });
      const checked: Trait = {
        address, group: groupKey, label: text(trait, "label", address), means: text(trait, "means", address),
        part: part as Trait["part"], kind: kind as Kind,
        rubric: kind === "score" && typeof trait.rubric === "string" ? trait.rubric : null, choices,
      };
      inGroup.push(checked);
      traits.set(address, checked);
    }
    groups.push({ key: groupKey, label: text(group, "label", groupName), traits: inGroup });
  }
  return { list: problems.length === 0 ? { version, groups, traits, rubrics } : null, problems, notes };
}

/** The whole list as compact text for a writer, with how to answer. */
export function describeList(list: TraitList): string {
  const lines = [`# Game fingerprint, version ${list.version}`, ""];
  if (list.rubrics.size > 0) {
    lines.push(`Scores are whole numbers from 0 to ${HIGHEST_SCORE}. What they stand for:`);
    for (const [name, steps] of list.rubrics) {
      lines.push(`- ${name}: ${steps.map(([score, meaning]) => `${score} = ${meaning}`).join(" | ")}`);
    }
    lines.push("");
  }
  for (const group of list.groups) {
    lines.push(`## ${group.key}: ${group.label}`);
    for (const trait of group.traits) {
      const kind = trait.rubric ? `${trait.kind}, ${trait.rubric}` : trait.kind;
      lines.push(`- ${trait.address} (${kind}) ${trait.label}. ${trait.means}`);
      if (trait.kind === "choices") lines.push(`  ${trait.choices.map((choice) => `${choice.key} = ${choice.label}`).join(" | ")}`);
    }
    lines.push("");
  }
  lines.push(
    "## How to answer",
    "One JSON object per game, several in one JSON list:",
    exampleAnswer(list),
    `- "knows" is well, partly or barely: how well you know this game. With barely, nothing else is needed.`,
    "- Leave out what the game doesn't have. A trait that is not written down means 0, false or no choice, and that is your judgement.",
    `- What you can't judge goes into "unknown", by address or as a whole group such as "${list.groups[0]!.key}.*". Never guess, and never write 0 for it.`,
    `- A trait with choices can have some and also stand in "unknown": those you chose are certain, and you can't judge the others.`,
  );
  return lines.join("\n");
}

function exampleAnswer(list: TraitList): string {
  const left = new Map(list.traits);
  const section = (kind: Kind, value: (trait: Trait) => unknown) => {
    const trait = [...left.values()].find((candidate) => candidate.kind === kind);
    if (!trait) return {};
    left.delete(trait.address);
    return { [SECTION[kind]]: { [trait.group]: { [trait.address.slice(trait.group.length + 1)]: value(trait) } } };
  };
  return JSON.stringify({
    game: 123, version: list.version, knows: "well",
    ...section("score", () => 8), ...section("flag", () => true), ...section("choices", (trait) => [trait.choices[0]!.key]),
    unknown: [...left.keys()].slice(-1),
  });
}

/** Where an answer keeps the values of each kind. */
export const SECTION = { score: "scores", flag: "flags", choices: "choices" } as const satisfies Record<Kind, string>;

export type Fields = Record<string, unknown>;

export function isFields(value: unknown): value is Fields {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A foreign value for a message: quoted, on one line, not too long, and without characters that Postgres refuses. */
export function show(value: unknown): string {
  const text = JSON.stringify(value) ?? "missing";
  return text.length > 80 ? `${text.slice(0, 77)}...` : text;
}
