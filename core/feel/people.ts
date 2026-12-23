/** Who plays, as far as a number says it: "a 7 year old" or "four people". */
export interface People {
  address: string;
  /** The words that said it, to be taken out of the text. */
  words: string;
}

const NUMBERS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const NUMBER = String.raw`(\d{1,3}|${NUMBERS.join("|")})`;
const AGE = new RegExp(String.raw`\b(?:aged?\s+${NUMBER}|${NUMBER}[\s-]*(?:years?|yrs?)[\s-]*olds?|${NUMBER}\s?(?:yo|y\/o))\b`, "i");
/** "My son who is 8", "for a girl (8)" and "kids 4 and 7". What fits the youngest fits all. */
const CHILD = new RegExp(String.raw`\b(?:kids?|child|children|sons?|daughters?|nephews?|nieces?|grand(?:son|daughter|child|kid)s?|boys?|girls?|brother|sister|(?<=\b(?:he|she)))[\s,(]*(?:(?:who|that)\s*)?(?:['’]?s\s+|is\s+|are\s+|(?:just\s+)?turn(?:s|ed|ing)\s+)?(?:only\s+|just\s+|aged?\s+|of\s+)?${NUMBER}(?=\s*(?:$|[,.;:!?)]|and\b|&|who\b|that\b|to\b|now\b|soon\b|next\b|this\b|today\b|tomorrow\b))(?:\s*(?:and|&|,)\s*\d{1,2}\b)*\)?`, "i");
/** "Co-op for 2" are two, and "for 2 hours" is a time. */
const FOR = new RegExp(String.raw`\bfor\s+(\d{1,2}|${NUMBERS.slice(1).join("|")})(?=\s*(?:$|[,.;:!?)]|on\b|in\b|to\b|with\b|at\b|who\b|and\b))`, "i");
const GROUP = new RegExp(String.raw`\b${NUMBER}[\s-]+(?:(other|more)\s+)?(people|persons|players?|adults|of us|friends|buddies|mates)\b`, "i");

const AGES: [under: number, address: string][] = [
  [6, "good_for.ages.age_3_5"], [8, "good_for.ages.age_6_7"], [10, "good_for.ages.age_8_9"], [13, "good_for.ages.age_10_12"],
  [16, "good_for.ages.age_13_15"], [18, "good_for.ages.age_16_17"], [Infinity, "good_for.ages.adults"],
];
const GROUPS: [under: number, address: string][] = [
  [2, "together.group.one"], [3, "together.group.two"], [5, "together.group.three_four"], [9, "together.group.five_eight"],
  [21, "together.group.nine_twenty"], [Infinity, "together.group.more"],
];

/** Finds how old somebody is, and how many play. */
export function findPeople(text: string): People[] {
  const age = AGE.exec(text) ?? CHILD.exec(text);
  const group = GROUP.exec(text) ?? FOR.exec(text);
  const found: People[] = [];
  if (age) found.push({ address: at(AGES, countOf(age[1] ?? age[2] ?? age[3] ?? "")), words: age[0] });
  if (group) {
    // "With three friends" are four.
    const isBeside = group[2] !== undefined || /friends|buddies|mates/i.test(group[3] ?? "");
    found.push({ address: at(GROUPS, countOf(group[1]!) + (isBeside ? 1 : 0)), words: group[0] });
  }
  return found;
}

const at = (steps: [under: number, address: string][], count: number): string => steps.find(([under]) => count < under)?.[1] ?? "";

const countOf = (text: string): number => (/^\d/.test(text) ? Number(text) : NUMBERS.indexOf(text.toLowerCase()) + 1);
