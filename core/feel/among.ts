import type { Play } from "../catalog/query.ts";
import { findPlay } from "./people.ts";

/** Which games somebody means at all, as far as a sentence says it: "from the 90s", "we have a ps5", "for two on one couch". */
export interface Among {
  upcoming?: true;
  play: Play | null;
  /** A platform by its slug, as the filters of the catalog name it. */
  platform: string | null;
  from: number | null;
  to: number | null;
}

type Years = [from: number | null, to: number | null];
type Span = [first: number, last: number];

const DECADES: Record<string, number> = { seventies: 1970, eighties: 1980, nineties: 1990, noughties: 2000 };
/** A year or a decade. Before the 70s nobody made games, so "the 40s" are the war. */
const TIME = String.raw`((?:(?:early|mid|late)[\s-]+)?['’]?(?:(?:19[789]|20[0-4])\d(?:['’]?s)?|[0789]0['’]?s|${Object.keys(DECADES).join("|")}))`;
const PARTS: Record<string, Span> = { early: [0, 3], mid: [4, 6], late: [7, 9] };
const MADE = "made|released|published|came out|come out|out";
const KINDS = "pc|dos|console|arcade|action|adventures?|point and clicks?|racing|fighting|puzzles?|strategy|horror|indie|city|co-?op|multiplayer|coop|turn-based|tactical|deck|survival|sports?|football|cozy|cosy|retro|classic|open world|first person|third person|narrative|story|sci-?fi|fantasy";
const GAMES = "games?|titles?|classics?|releases?|shooters?|fps|platformers?|[jca]?rpgs?|racers?|fighters?|strategy|rts|shmups?|beat em ups?|builders?|adventures?|puzzlers?|puzzles?|sims?|simulators?|simulations?|metroidvanias?|rogue-?li[kt]es?|souls-?likes?|deckbuilders?|deck builders?|visual novels?|indies?|mmos?";
/** A game from the 90s and one that plays in the 90s are not the same. A decade alone means where it plays, unless one of these follows. */
const KIND = String.raw`(?=\s+(?:(?:${KINDS})[\s-]+){0,3}(?:${GAMES})\b)`;
/** "New" can stand before any kind, but "a new language game" is about a language. */
const ANY_KIND = String.raw`(?=\s+(?:(?!(?:language|world|life|ideas?|mechanics?|abilit|skills?|things?|people|friends?|player|gamer|pc|gpu|phone|laptop|console|year|parents?|twist|to|in|and|with|for|experience|take)\b)[\w-]+\s+){0,3}(?:${GAMES})\b)`;
/** So many years back "new" and "recent" go. */
const [NEW, RECENT] = [2, 5];
const COUNTS: Record<string, number> = { few: RECENT, "couple of": 2, two: 2, three: 3, four: 4, five: 5, ten: 10 };

/** What stands in the words that were found: one time, the later one of two, or a number of years. */
interface Said {
  one: Span;
  other: Span;
  count: number;
  now: number;
}

type Reader = [pattern: RegExp, read: (said: Said) => Years];
const reader = (pattern: string, read: Reader[1]): Reader => [new RegExp(String.raw`(?<![\w-])(?:${pattern})(?![\w-])`, "giu"), read];

/** The first one that fits says it. */
const READERS: Reader[] = [
  reader(String.raw`(?:(?:(?:${MADE})\s+)?(?:from|between|in|of)\s+)(?:the\s+)?${TIME}\s*(?:-|–|to|and|or|until)\s*(?:the\s+)?${TIME}`, ({ one, other }) => [one[0], other[1]]),
  reader(String.raw`(?:(?:${MADE})\s+)?(?:since\s+(?:the\s+)?${TIME}|(?:from\s+)?(?:the\s+)?${TIME}\s+(?:on|onwards?|(?:and|or)\s+(?:up|later|newer|after)))`, ({ one }) => [one[0], null]),
  reader(String.raw`(?:(?:${MADE}|from)\s+)?(?:after|post|newer than|later than)[\s-]+(?:the\s+)?${TIME}`, ({ one }) => [one[1] + 1, null]),
  reader(String.raw`(?:(?:${MADE}|from)\s+)?(?:before|pre|older than|prior to)[\s-]+(?:the\s+)?${TIME}`, ({ one }) => [null, one[0] - 1]),
  reader(String.raw`(?:(?:${MADE}|from)\s+)?(?:until|till|up to)\s+(?:the\s+)?${TIME}`, ({ one }) => [null, one[1]]),
  reader(String.raw`(?:(?:${MADE})\s+(?:(?:in|around|during)\s+)?|(?:from|of)\s+(?:(?:around|about|like|circa|maybe)\s+)?)(?:the\s+)?${TIME}`, ({ one }) => one),
  reader(`${TIME}${KIND}`, ({ one }) => one),
  // "2023 indie puzzle", and what somebody played as a child.
  reader(String.raw`(?<=^\W*)${TIME}(?<=\d{4})(?=\s+\p{L})|(?<=\b(?:${GAMES})\s+)${TIME}(?<=\d{4})(?=\W*$)`, ({ one }) => one),
  reader(String.raw`(?:(?:my|our)\s+)?(?:childhood|youth|teens|teenage years|(?:as|when i was) (?:a )?(?:kid|child|teenager|little|young))\s+(?:in|during)\s+(?:the\s+)?${TIME}`, ({ one }) => one),
  reader(String.raw`(?:(?:${MADE})\s+(?:(?:in|within|during)\s+)?|(?:from|of)\s+)(?:the\s+)?(?:last|past)\s+(few|couple of|\d{1,2}|two|three|four|five|ten)\s+years?`, ({ count, now }) => [now - count, null]),
  reader(String.raw`(?:(?:${MADE})\s+)?(?:from\s+)?this year`, ({ now }) => [now, now]),
  reader(String.raw`(?:${MADE}|from)\s+last year`, ({ now }) => [now - 1, now - 1]),
  reader(String.raw`(?:${MADE})\s+(?:recently|lately)|(?:recently|newly)\s+(?:${MADE})|(?:from\s+)?recent years|(?:something|anything)\s+recent|(?:(?:more|most)\s+)?recent${ANY_KIND}|newe(?:r|st)${ANY_KIND}|latest${ANY_KIND}`, ({ now }) => [now - RECENT, null]),
  // "New game plus" is something that a game has.
  reader(String.raw`(?:brand\s+)?new(?!\s+games?\s*(?:plus|\+))${ANY_KIND}`, ({ now }) => [now - NEW, null]),
];

/** "Set in the 80s", "music from the 80s" and "feels like a game from the 90s" say nothing about when a game was made. */
const OTHERWISE = new RegExp(
  String.raw`(?:\b(?:set|takes? place|taking place|happens?|plays)|\b(?:music|songs?|soundtracks?|hits|bands?|cars?|clothes|fashion|toys|movies?|films?|shows?|cartoons?|tech|technology|computers?|style|looks?|vibes?|mood|feeling|aesthetics?)` +
    String.raw`|(?:(?<!\b(?:i|we|you|they|he|she|would|really) )\blike|\b(?:style|spirit|vein) of|\breminds \w+ of|\b(?:inspired by|homage to|throwback to))(?:\s+(?:an?|the|those|these|old|good|some|something|stuff|things|games?))*)\s*$`,
  "i",
);
const REFUSED = /\b(?:not|no|nothing|never|none|dont want|don't want|except|without|isn't|isnt)(?:\s+(?:anything|games?|stuff|things?|made|released))?\s*$/i;

/** Of each platform the names that nothing else has, and those that are words of their own and need "on", "for" or "have" before them. */
const PLATFORMS: [slug: string, names: string, words?: string][] = [
  ["win", "pc, steam deck, on steam", "windows"], ["mac", "macbook, macos, imac", "mac"], ["linux", "linux"], ["dos", "ms dos", "dos"],
  // Who says no more than "my PlayStation" can have the newest one, and that plays the games of the one before too.
  ["ps5", "ps5, playstation 5"], ["ps4--1", "ps4, playstation 4, playstation"], ["ps3", "ps3, playstation 3"], ["ps2", "ps2, playstation 2"],
  ["ps", "ps1, psx, ps one, playstation 1, playstation one, first playstation, original playstation"], ["psp", "psp, playstation portable"], ["psvita", "ps vita, playstation vita", "vita"], ["psvr2", "psvr2, playstation vr2"], ["psvr", "psvr, playstation vr"],
  ["series-x-s", "xbox series, xbox series x, xbox series s", "series x, series s"], ["xboxone", "xbox one, xbox"], ["xbox360", "xbox 360"], ["xbox", "first xbox, original xbox"],
  ["switch-2", "nintendo switch 2, switch 2"], ["switch", "nintendo switch", "switch, nintendo"], ["wiiu", "wii u"], ["wii", "nintendo wii", "wii"], ["ngc", "gamecube"], ["n64", "n64, nintendo 64"],
  ["snes", "snes, super nes, super nintendo, super nintendo entertainment system, super famicom"], ["nes", "nes, nintendo entertainment system"],
  ["3ds", "3ds"], ["nds", "nintendo ds, nds", "ds"], ["gba", "gba, game boy advance"], ["gbc", "gbc, game boy color, game boy colour"], ["gb", "game boy"],
  ["genesis-slash-megadrive", "mega drive, sega genesis", "genesis, sega"], ["dc", "dreamcast"], ["saturn", "sega saturn", "saturn"], ["sms", "master system"], ["gamegear", "game gear"],
  ["amiga", "amiga"], ["c64", "c64, commodore 64"], ["atari-st", "atari st"], ["atari2600", "atari 2600", "atari"], ["zxs", "zx spectrum", "spectrum"],
  ["ios", "iphone, ipad, ios"], ["android", "android phone, android tablet", "android"], ["browser", "browser game, browser games, in the browser, in my browser, in a browser"], ["meta-quest-2", "meta quest, oculus quest"],
];
const bare = (name: string) => name.toLowerCase().replace(/[\s-]+/g, "");
const slugs = new Map(PLATFORMS.flatMap(([slug, names, words = ""]) => [...names.split(", "), ...words.split(", ")].filter(Boolean).map((name) => [bare(name), slug] as const)));
/** What people call them, the usual ones first. */
export const PLATFORM_NAMES: string[] = [["switch", "playstation", "xbox"], ...PLATFORMS.map(([, names, words = ""]) => [...names.split(", "), ...words.split(", ")].filter((name) => name && !/^(?:on|in|first|original) /.test(name)))].flat();
/** The longest first, because "Xbox" also stands in "Xbox 360". "Game Boy" is written in one word or two. */
const oneOf = (names: string[]) => names.toSorted((a, b) => b.length - a.length).map((name) => name.replaceAll(" ", String.raw`[\s-]*`)).join("|");
const NAMES = oneOf(PLATFORMS.flatMap(([, names]) => names.split(", ")));
const ANY_NAME = oneOf(PLATFORMS.flatMap(([, names, words = ""]) => [...names.split(", "), ...words.split(", ")]).filter(Boolean));
const HAVE = String.raw`(?:(?:(?:playable|available|works|runs|${MADE})\s+)?(?:on|for|from|with)|(?:(?:i|we|they)\s+)?(?:only\s+|just\s+)?(?:have|has|got|own)(?:\s+got)?)(?:\s+(?:an?|the|my|our|his|her|their|old|new|nintendo|sega))*\s+`;
/** A PC Engine is no PC, who builds one says nothing about where it runs, and "PS1 graphics" are a look. */
const PLATFORM = new RegExp(String.raw`(?<![\w-]|\bbuild(?:ing)?\s+(?:an?|my|your)\s+)(?:(?:${HAVE}|(?<=(?:${ANY_NAME})\s+)(?:and|or)\s+)(${ANY_NAME})|(${NAMES})|(${ANY_NAME})(?=\s+(?:era|exclusives?|version|${GAMES})\b)|(?<=^\s*)(${ANY_NAME})(?=\s*$))(?![\w-]|\s+(?:engine|build\w*)|[\s-]+(?:era\s+)?(?:graphics|styled?|looks?|looking|aesthetics?|vibes?|feel|like))(?:[\s-]+(?:era|exclusives?|version|console)\b)?`, "gi");

/**
 * Finds whom somebody plays with, years and a platform in a sentence, and gives
 * back what else it says. The words for company stay in it, because they also
 * say how a game should be: not all that two can play are good for a couch.
 */
export function findAmong(text: string, now = new Date().getFullYear()): Among & { rest: string } {
  const on = platformIn(text);
  const future = /\b(?:upcoming|unreleased|coming soon|not out yet)\b/i.exec(on.rest);
  const upcoming = future && !REFUSED.test(on.rest.slice(0, future.index));
  const { years: [from, to], rest } = yearsIn(upcoming ? on.rest.replace(future[0], " ") : on.rest, now);
  return { ...(upcoming && { upcoming: true }), play: findPlay(rest), platform: on.platform, from, to, rest };
}

const [FIRST_WORD, LAST_WORD, TIME_FIRST, TIME_LAST] = [`^(${ANY_NAME})(?=\\s)`, `(?<=\\s)(${ANY_NAME})$`, `^${TIME}(?=\\s|$)`, `(?<=\\s)${TIME}$`].map((pattern) => new RegExp(pattern, "i")) as [RegExp, RegExp, RegExp, RegExp];
/** More words than that at a time are a sentence, and in one "switch" can begin anything. */
const FEW_WORDS = 3;
/** What comes out later than in so many years is no year, but a name such as "2048". */
const AHEAD = 2;

/**
 * The same for the few words of a search. Nobody writes "on the" there, so in
 * "horror switch" and "1998 racing" the platform and the year stand alone.
 */
export function findAmongFew(text: string, now = new Date().getFullYear()): Among & { rest: string } {
  const said = findAmong(text.trim(), now);
  let rest = said.rest.trim();
  const cut = (...patterns: RegExp[]) => {
    const found = patterns.map((pattern) => pattern.exec(rest)).find((match) => match && !REFUSED.test(rest.slice(0, match.index)));
    if (found) rest = `${rest.slice(0, found.index)} ${rest.slice(found.index + found[0].length)}`.trim();
    return found?.[1] ?? null;
  };
  const isTimed = said.from !== null || said.to !== null;
  // "Horror 1998 switch" has the year in its middle until the platform is gone.
  for (let turn = 0; turn < 2; turn += 1) {
    if (said.platform === null) said.platform = slugs.get(bare(cut(LAST_WORD, ...(rest.split(/\s+/).length <= FEW_WORDS ? [FIRST_WORD] : [])) ?? "")) ?? null;
    if (isTimed || said.from !== null) continue;
    const before = rest;
    const time = cut(TIME_LAST, TIME_FIRST);
    const [from, to] = time ? spanOf(time) : [Infinity, Infinity];
    if (from <= now + AHEAD) [said.from, said.to] = [from, to];
    else rest = before;
  }
  return { ...said, rest };
}

/** The search knows one platform. Who names two would miss half of the games, so then none counts. */
function platformIn(text: string): { platform: string | null; rest: string } {
  const found = [...text.matchAll(PLATFORM)].filter(({ index }) => !REFUSED.test(text.slice(0, index)));
  const named = new Set(found.map(([, ...names]) => slugs.get(bare(names.find(Boolean) ?? ""))));
  const [platform] = named;
  return platform && named.size === 1 ? { platform, rest: found.reduce((rest, [words]) => rest.replace(words, " , "), text) } : { platform: null, rest: text };
}

function yearsIn(text: string, now: number): { years: Years; rest: string } {
  for (const [pattern, read] of READERS) {
    for (const match of text.matchAll(pattern)) {
      const before = text.slice(0, match.index);
      if (OTHERWISE.test(before)) continue;
      const [one = "", other = one] = match.slice(1).filter(Boolean);
      const refusal = REFUSED.exec(before);
      const said = read({ one: spanOf(one), other: spanOf(other), count: COUNTS[one.toLowerCase()] ?? Number(one), now });
      const years = refusal ? otherThan(said) : said;
      if (years) return { years, rest: `${before.slice(0, refusal?.index)} , ${text.slice(match.index + match[0].length)}` };
    }
  }
  return { years: [null, null], rest: text };
}

/** "Nothing before 2010" is everything since. All but the 90s are no years from one to another. */
function otherThan([from, to]: Years): Years | null {
  if (from === null) return to === null ? null : [to + 1, null];
  return to === null ? [null, from - 1] : null;
}

function spanOf(time: string): Span {
  const words = time.toLowerCase();
  const [digits = ""] = /\d+/.exec(words) ?? [];
  const year = Number(digits);
  if (digits.length === 4 && !words.endsWith("s")) return [year, year];
  const named = Object.keys(DECADES).find((name) => words.endsWith(name));
  const decade = named === undefined ? year + (digits.length === 4 ? 0 : year < 70 ? 2000 : 1900) : (DECADES[named] ?? 0);
  const [first, last] = PARTS[/^(?:early|mid|late)/.exec(words)?.[0] ?? ""] ?? [0, 9];
  return [decade + first, decade + last];
}
