import type { Play } from "../catalog/query.ts";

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
const CHILD = new RegExp(String.raw`\b(?:kids?|child|children|sons?|daughters?|nephews?|nieces?|grand(?:son|daughter|child|kid)s?|boys?|girls?|brother|sister|(?<=\b(?:he|she)))[\s,(]*(?:(?:who|that)\s*)?(?:['’]?s\s+|is\s+|are\s+|(?:just\s+)?turn(?:s|ed|ing)\s+)?(?:only\s+|just\s+|aged?\s+|of\s+)?${NUMBER}(?=\s*(?:$|[,.;:!?)]|and\b|&|who\b|that\b|to\b|now\b|soon\b|next\b|this\b|today\b|tomorrow\b))(?:\s*(?:and|&|,)\s*${NUMBER}\b)*\)?`, "i");
/** "Co-op for 2" are two, and "for 2 hours" is a time. */
const FOR = new RegExp(String.raw`\bfor\s+(\d{1,2}|${NUMBERS.slice(1).join("|")})(?=\s*(?:$|[,.;:!?)]|on\b|online\b|in\b|to\b|with\b|at\b|who\b|and\b))`, "i");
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
  const child = CHILD.exec(text);
  const age = child ?? AGE.exec(text);
  const group = groupIn(text);
  const found: People[] = [];
  if (age) {
    const ages = child ? [...child[0].matchAll(new RegExp(String.raw`\b${NUMBER}\b`, "gi"))].map((match) => countOf(match[1]!)) : [countOf(age[1] ?? age[2] ?? age[3]!)];
    found.push({ address: at(AGES, Math.min(...ages)), words: age[0] });
  }
  if (group) found.push({ address: at(GROUPS, group.count), words: group.words });
  return found;
}

/** "One of us never plays" doesn't say how many there are. */
const ONE_OF_US = /\bone of us\b/gi;

function groupIn(text: string): { count: number; words: string } | null {
  const said = text.replace(ONE_OF_US, "some of us");
  const group = GROUP.exec(said) ?? FOR.exec(said);
  if (!group) return null;
  // "With three friends" are four.
  const isBeside = group[2] !== undefined || /friends|buddies|mates/i.test(group[3] ?? "");
  return { count: countOf(group[1]!) + (isBeside ? 1 : 0), words: group[0] };
}

const ONE = "friend|buddy|mate|son|daughter|kid|child|wife|husband|spouse|girlfriend|boyfriend|gf|bf|partner|fianc[eé]e?|brother|sister|sibling|dad|father|mom|mum|mother|grand(?:ma|pa|mother|father|son|daughter|child|kid)|nephew|niece|cousin|uncle|aunt|roommate|flatmate|colleague|coworker|neighbou?r";
const SEVERAL = "(?:friend|mate|son|daughter|kid|brother|sister|sibling|grand(?:son|daughter|kid)|nephew|niece|cousin|roommate|flatmate|colleague|coworker|neighbou?r)s|buddies|(?:grand)?children|family|parents|others";
/** "My little brother", "two kids" and "friends", of whom nobody knows how many. */
const SOMEBODY = String.raw`(?<![\p{L}\d-])(?:(?:my|our|an?|the|his|her|their)\s+)?(?:${NUMBER}\s+(?!(?:years?|yrs?|yo)\b))?(?:(?!(?:and|or|who|that|which|while|when|where|in|on|at|to|is|are|from|for|of|with)\b)[\p{L}\d-]+\s+){0,3}?(?:(?:${ONE})(?!['’\p{L}])|(${SEVERAL})(?!\p{L}))`;
const THEM = String.raw`(${SOMEBODY}(?:\s*(?:and|&|\+)\s*${SOMEBODY})*)`;
/** Beside whom somebody plays: "with my wife and two kids", "me and my gf" and "my husband and I". */
const BESIDE = [String.raw`(?:with|against|versus|vs|(?:me|i)\s+(?:and|&|\+))\s+${THEM}`, String.raw`${THEM}\s+(?:and|&|\+)\s+(?:me|i|myself)(?!['’\p{L}])`].map((said) => new RegExp(String.raw`(?<!\p{L})${said}`, "iu"));
const COUPLE = /\b(?:for|as|are)\s+(?:an?\s+)?couples?\b(?!\s+of\b)/i;
const PLAYERS = /\b([2-9])(?:p|players?)\b/i;
/** Who a game is about says nothing about who plays it. */
const ABOUT = new RegExp(String.raw`(?<!\p{L})about\s+${THEM}`, "giu");

/** How many play, with whoever asks among them. Null for "with friends", who can be any number. */
function playersIn(text: string): number | null {
  const group = groupIn(text);
  if (group) return group.count;
  const [, players] = PLAYERS.exec(text) ?? [];
  if (players) return Number(players);
  if (COUPLE.test(text)) return 2;
  const [, them] = BESIDE[0]!.exec(text) ?? BESIDE[1]!.exec(text) ?? [];
  if (!them) return null;
  const counts = [...them.matchAll(new RegExp(SOMEBODY, "giu"))].map(([, count, several]) => (count ? countOf(count) : several ? null : 1));
  return counts.includes(null) ? null : counts.reduce<number>((all, count) => all + (count ?? 0), 1);
}

const SCREEN = /\b(?:split[\s-]*screen|couch|sofa|(?:one|same|single|shared)\s+(?:screen|keyboard|tv|television|console|pc|computer)|local(?:ly)?(?=\s+(?:\w+\s+){0,2}(?:co-?op|multiplayer|versus|pvp|play)\b))\b/gi;
/** Places that by their own word need two at least: "couch co-op", "co-op on the couch", "split screen" and "online co-op". */
const COMPANY = "(?:co-?op|multiplayer|versus|pvp)";
const NEEDS_TWO = new RegExp(String.raw`\b(?:split[\s-]*screen|(?:couch|sofa|same[\s-]screen|local|online)[\s-]+${COMPANY}|${COMPANY}[\s,]+(?:on\s+)?(?:(?:the|a|one|our|my|same)\s+)*(?:couch|sofa|screen|tv|online))\b`, "gi");
/** What always needs a connection says nothing about others, and a shop is no company. */
const ONLINE = /(?<!\balways[\s-])\b(?:online(?!\s+(?:stores?|shops?|accounts?|connection|features?|only)\b)|over the internet)\b/gi;
const REFUSED = /\b(?:not|no|never|without|nothing|dont|don't|don’t|doesnt|doesn't|doesn’t|isnt|isn't|isn’t|instead of|rather than|hates?)\s+(?:(?:want|need|have|like|any|be|to|on|in|the|an?|playing|play|or|and|local|couch|split|screen|online|co-?op|multiplayer)[\s-]+){0,5}$/i;

/**
 * Which games somebody can play at all with those whom they name. It takes a
 * place, and a number or a word that needs two at least, such as "couch co-op".
 * "For two" can be on a couch or online, and "with friends online" can be two
 * or twenty. For three it is what four can play, because hardly any game ends
 * at three. Who names two places would miss half of the games with either, so
 * then none counts.
 */
export function findPlay(text: string): Play | null {
  const isSaid = (what: RegExp) => [...text.matchAll(what)].some(({ index }) => !REFUSED.test(text.slice(0, index)));
  const [onScreen, online] = [isSaid(SCREEN), isSaid(ONLINE)];
  const players = playersIn(text.replace(ABOUT, " ")) ?? (isSaid(NEEDS_TWO) ? 2 : null);
  if (onScreen === online || players === null || players < 2) return null;
  // Larger parties keep their group wish instead of accepting a smaller game.
  if (players > 8) return null;
  const count = players === 2 ? "two" : players <= 4 ? "four" : players as 5 | 6 | 7 | 8;
  return `${count}-${online ? "online" : "on-one-screen"}`;
}

const at = (steps: [under: number, address: string][], count: number): string => steps.find(([under]) => count < under)?.[1] ?? "";

const countOf = (text: string): number => (/^\d/.test(text) ? Number(text) : NUMBERS.indexOf(text.toLowerCase()) + 1);
