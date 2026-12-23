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

const [ONES, LYING] = ["kids?|children|baby|babies|toddlers?|sons?|daughters?|wife|husband|girlfriend|boyfriend|partner|gf|bf|family|everyone|everybody", "in bed|asleep|sleeping|napping|not home|gone|away"];
const COUNT = String.raw`\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple of|several`;
/** What a computer runs says nothing about runs, and what works on one nothing about work. */
const RUNS_ON = /\b(?:runs?|running|works?|working|plays?|playable)\s+(?:(?:well|fine|great|smoothly|ok|okay|even|also)\s+)*(?=on\s+(?:[\w'-]+\s+){0,4}?(?:laptops?|notebooks?|netbooks?|chromebooks?|macbooks?|potato|potatoes|toasters?|pcs?|computers?|hardware|machine|gpu|graphics|fridge|calculator|anything|everything|phones?|tablets?|steam deck|deck)\b)/gi;
/** Who runs through a city, or out of air, does no athletics. */
const RUNS_THROUGH = /\b(?:run|runs|running)\s+(?=(?:through|across|over|along|out of)\b)/gi;
/** "To the beat" is music, and "hard to beat" is not. */
const BEATS = /\b(can|could|to|will|would|i|you|already|never)\s+beat\b(?!\s+(?:\w+\s+){0,2}up\b)|\bbeat(?=\s+(?:me|us|him|her|them|you|it|this|in|at)\b)(?!\s+\w+\s+up\b)/gi;
/** Words as a weapon are about words. */
const AS_A_WEAPON = /\b([\w']+)\s+(?:as|is|are)\s+(?:(?:an?|the|my|your|our|their)\s+)?weapons?\b/gi;
/** "Like Zelda, but tiny and short": what is small here is the whole game, and no hero, room or child. */
const SMALL = /(?<!\b(?:is|are|was|am|be|being|so|too|feel|how|their|our|my|the|a|for|with|not)\s+)\b(?:tiny|tinier|small|smaller)\b(?=\s*(?:$|[,.;!?]|and\b|but\b))/gi;

const NO_HUMAN = "monsters?|robots?|androids?|ghosts?|aliens?|vampires?|demons?|dragons?|zombies?|skeletons?|werewol(?:f|ves)|mermaids?|gods?|goddess|machines?|ai|pigeons?|swords?|weapons?";
/** Who dates monsters wants them for more than a fight. A love that only stands beside a monster says nothing of the kind. */
const LOVED = new RegExp(String.raw`\b(?:(dat(?:e|es|ing)(?:\s+(?:sims?|games?))?|romanc(?:e|es|ing))[\s,]+(?:(?:but|with|and|for|an?|the|some|cute|hot|weird)\s+)*|(?:(?:fall|falls|falling|fell)\s+)?(?:in\s+)?love\s+with\s+(?:an?\s+|the\s+|my\s+)?)(${NO_HUMAN})\b(?!\s+(?:slaying|hunting|hunter|fights?|fighting|combat))`, "gi");
/** Who is one of these plays it, and it has a trait of its own in the list. */
const AS_ONE = /\b(?:(?:i|you)(?:\s+(?:am|are)|['’]?m|['’]?re)|(?:play|playing)(?:\s+as)?|be|being)\s+an?\s+(sharks?|birds?|pigeon|eagle|seagull|fish|frog|toad|lizard|snake|crocodile|monkey|ape|gorilla)\b/gi;

/** "Instead of fighting you cook" turns fighting down, and not the cooking. */
const INSTEAD = /\b((?:instead of|rather than)\s+[^,.;!?]+?)\s+(?=(?:you|i|we)\b)/gi;

/** How somebody sits there and that they ask at all. A cup of tea is no food in a game, and who has a broken leg wants no game about it. */
const SCENE = new RegExp(
  String.raw`\b(?:(?:i|we)(?:'m|'re|m| am| are)?\s+hop(?:e|ing)(?:\s+(?:you|that|this|it|somebody|someone))*|(?:can|could|please)\s+(?:(?:you|someone|somebody|anyone|anybody)\s+)?(?:please\s+)?help(?:\s+(?:me|us))?(?:\s+out)?|help\s+(?:me|us)(?:\s+(?:out|find|choose|decide|pick))?`
    + String.raw`|right (?:now|away)|between jobs|(?:lying|laying) (?=on|in|around|down)|stuck (?=at|in|on|with|home|inside)|able to|(?:want|wants|curious)\s+to\s+see\s+what\s+(?:it|this|he|she|they)\s+can\s+do`
    + String.raw`|(?:the\s+|my\s+|our\s+)?(?:${ONES})(?:\s+(?:is|are|s))?(?:\s+(?:finally|already|now|all))*\s+(?:${LYING})`
    + String.raw`|(?:(?:a|an|one|two|some|my|with)\s+)*(?:cups?|mugs?|glass(?:es)?|bottles?|pints?|cans?|slices?|pots?)\s+of\s+\w+(?=\s*(?:$|[,.;!?]|and\b|or\b|beside|next|by|in|on|with))`
    + String.raw`|bro(?:ke|ken)\s+(?:my\s+|his\s+|her\s+|an?\s+)?(?:legs?|foot|ankle|hip|ribs?|knee)`
    + String.raw`|(?:${COUNT})\s+(?=(?:weeks?|months?)\b)|free\s+(?=(?:time|evenings?|nights?|days?|mornings?|afternoons?|weekends?|hours?|minutes?)\b)|(?:huge|big|massive|great)\s+(?=fans?\b))`,
  "gi",
);

/** On the couch one can also lie alone. */
const ON_THE_COUCH = /\b(co-?op|\d|two|three|four|us|friends?|together|brothers?|sisters?|wife|husband|girlfriend|boyfriend|gf|bf|kids?|sons?|daughters?)\b([^,.;!?]*?)\s+on\s+(?:the|a|one|our|my)\s+(?:couch|sofa)\b/gi;

/** Says a few things the way the rest of the reading knows them: "violence-free" has no violence, and "kid friendly" is for kids. */
export const plainly = (text: string, isKnown: (words: string) => boolean): string =>
  text
    .replace(MARKS, " ")
    .replace(RUNS_ON, " ")
    .replace(RUNS_THROUGH, " ")
    .replace(BEATS, "$1")
    .replace(AS_A_WEAPON, (said, what: string) => (isKnown(said) ? said : what))
    .replace(SMALL, "small world")
    .replace(INSTEAD, "$1 , ")
    .replace(LOVED, (_, dating: string | undefined, whom: string) => `${dating ? "romance , " : ""}love with someone who isn't human , ${whom} `)
    .replace(AS_ONE, "play as an animal , $1 ")
    .replace(SCENE, " ")
    .replace(ON_THE_COUCH, "$1$2 , same couch , ")
    .replace(FREE, (said, what: string) => (isKnown(said) ? said : ` no ${what} , `))
    .replace(/\b([\w']+)[\s-]+friendly\b/gi, (said, whom: string) => (isKnown(said) ? said : `${whom} , `));
