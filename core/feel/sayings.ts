/** Ways of saying something that a list of words can't hold. */

/** What stands before a word and picks one of its meanings: somebody who runs a hotel isn't locked up in one, and who learns history isn't in the middle of it. */
const AFTER: { said: Set<string>; between: Set<string>; needsMore: boolean; within: string }[] = [
  { said: new Set("run running manage managing own owning operate operating open opening boss owner ceo charge".split(" ")), between: new Set("a an the my your our own of small little tiny big huge whole".split(" ")), needsMore: false, within: "make.in_charge_of." },
  { said: new Set("as be being am are is become becoming play playing youre were".split(" ")), between: new Set("a an as the".split(" ")), needsMore: true, within: "lead." },
  { said: new Set("learn learning teach teaches teaching".split(" ")), between: new Set("a an the about to how some me my him her them us kid kids son daughter children".split(" ")), needsMore: false, within: "good_for.teaches." },
];

/** The word behind such a beginning, and where in the list it has to be looked for. */
export function saidAfter([first = "", ...rest]: string[]): { words: string[]; within: string } | null {
  const after = AFTER.find(({ said }) => said.has(first));
  if (!after) return null;
  const begins = rest.findIndex((word) => !after.between.has(word));
  return begins < (after.needsMore ? 1 : 0) ? null : { words: rest.slice(begins), within: after.within };
}

/** Where words from the list count only behind such a beginning. "My crew" alone says nothing about who is in charge of one. */
export const ONLY_AFTER = "make.in_charge_of.";

/** In "free to play" and "for free" it isn't something else that is missing. */
const FREE = /\b(?!(?:is|are|for|completely|totally|really|and|or|the|a|be|play|any)\b)(\w+)(?:-free\b|\s+free\b(?=\s*(?:$|[,.;!?]|games?|fun|play|and|but)))/gi;
/** "A 9/10 story" and "9 out of 10" are praise. */
const MARKS = /\b\d{1,2}(?:\s*\/\s*|\s+out of\s+)10\b/gi;

/** Says a few things the way the rest of the reading knows them: "violence-free" has no violence, and "kid friendly" is for kids. */
export const plainly = (text: string, isKnown: (words: string) => boolean): string =>
  text
    .replace(MARKS, " ")
    .replace(FREE, (said, what: string) => (isKnown(said) ? said : ` no ${what} , `))
    .replace(/\b([\w']+)[\s-]+friendly\b/gi, (said, whom: string) => (isKnown(said) ? said : `${whom} , `));
