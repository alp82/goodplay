/**
 * How German says what single words can't, rewritten into English or into a
 * German way that is easier to read. `german.ts` applies them one after the
 * other, so a rule can count on those above it.
 */
/** So many of the rules only find other ways to say "like". */
export const SAYS_LIKE = 4;

const COUNTS: Record<string, string> = { zwei: "2", drei: "3", vier: "4", fünf: "5", sechs: "6", sieben: "7", acht: "8", neun: "9", zehn: "10", zwölf: "12", fünfzehn: "15", zwanzig: "20", dreißig: "30", fünfzig: "50", hundert: "100" };
const COUNT = String.raw`(?:\d+(?:[.,]\d+)?|${Object.keys(COUNTS).join("|")})`;
const TOGETHER: Record<string, number> = { zweit: 2, dritt: 3, viert: 4, fünft: 5, sechst: 6, siebt: 7, acht: 8 };
const TENS: Record<string, string> = { siebziger: "70", achtziger: "80", neunziger: "90", nuller: "00" };
const DECADE = String.raw`(?:((?:1[789]|20)?\d0)er|(${Object.keys(TENS).join("|")}))(?:n|[-\s]?jahren?)?`;
const YEAR = String.raw`(?:19[789]|20[0-4])\d`;
const rule = (pattern: string, says: string | ((...found: string[]) => string)) => [new RegExp(String.raw`(?<![\p{L}\d])(?:${pattern})(?!(?<=[\p{L}\d])[\p{L}\d])`, "giu"), says] as const;
const inTens = (tens = "", name = ""): string => `${tens || TENS[name.toLowerCase()] || ""}s`;

/** What single words can't say: numbers, times, ages, and what stands behind the thing that it is about. */
export const RULES = [
  rule(String.raw`(?:nicht\s+)?(?:mehr\s+)?(?:so\s+(?:was|etwas)|ähnlich|genau\s?so)\s+wie`, "wie"),
  rule(String.raw`ähnlich\s+zu|im\s+sti(?:l|le)\s+von|in\s+der\s+art\s+von|à\s+la|a\s+la|erinnert\s+an|alternativen?\s+zu|fans?\s+von`, "wie"),
  rule(String.raw`([\p{L}\d]+)-(?:ähnlich|artig|mäßig|like)(?:e[snrm]?)?`, "wie $1 ,"),
  rule(String.raw`wie\s+(?:(?:im|in|bei|beim|auf)(?:\s+(?:der|dem|den))?(?:\s+alten?)?|(?:der|die|das|den|dem)\s+alten?)`, "wie"),
  rule(String.raw`weder\s+([^,.;]+?)\s+noch`, "ohne $1 , ohne"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)(?:mit\s+)?([^,.;]+?)\s+(?:mag|will|möchte|brauche?|muss|soll|sollte|darf|gefällt|gefallen)\s+(?:(?:ich|wir|es|er|sie|mir|uns|da)\s+)*(?:nicht|nich)(?:\s+(?:sein|haben|vorkommen|dabei|drin))*`, "ohne $1"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)([^,.;]+?)\s+(?:mag|liebe|mögen|gefällt|gefallen)\s+(?:ich|wir|mir|uns|ihm|ihr)`, "mag $1"),
  rule(String.raw`(?<=^\s*|[,.;]\s*)([^,.;]+?)\s+(?:langweil(?:t|en)|nerv(?:t|en))\s+(?:mich|uns)`, "ohne $1"),
  rule(String.raw`(?:ein(?:en|e)?|(?:m|d)ein(?:en|e)?|das|die|den)\s+(?:(?:kleine[sn]?|eigene[sn]?|altes?)\s+)*([\p{L}-]+)((?:\s+(?:am|im|auf)\s+(?:de[rm]\s+)?\p{L}+)?)\s+(?:führen?|führt|leiten?|leitet|betreiben?|managen?|aufbauen)`, "run a $1$2"),
  rule(String.raw`(ich|er|sie|wir|kinder)\s+(?:liebe|lieben)`, "$1 mag"),
  rule(String.raw`(${COUNT})(?:\s*-\s*|\s+)?jährige[rnsm]?`, (_, count = "") => `${numberOf(count)} years old`),
  rule(String.raw`(?:(?:ist|sind|wird|gerade)\s+)*(${COUNT})\s+jahren?\s+alt`, (_, count = "") => `${numberOf(count)} years old`),
  rule(String.raw`ab\s+(\d{1,2})(?:\s+jahren?)?(?!\s*(?:stunden|minuten|personen|spieler))`, "aged $1"),
  rule(String.raw`er\s+(?:ist|wird)\s+(?=${COUNT})`, "he is "),
  rule(String.raw`sie\s+(?:ist|wird)\s+(?=${COUNT})`, "she is "),
  rule(String.raw`(?:ist|wird)\s+(?=${COUNT}(?![\p{L}\d]))`, "is "),
  rule(String.raw`zu\s+(${Object.keys(TOGETHER).join("|")})`, (_, count = "") => `${TOGETHER[count.toLowerCase()]} people`),
  rule(String.raw`(?:für\s+)?(${COUNT})\s+(?:personen|leuten?|spielern?|mitspielern?)`, (_, count = "") => `${numberOf(count)} people`),
  rule(String.raw`für\s+(${Object.keys(COUNTS).join("|")})`, (_, count = "") => `for ${numberOf(count)}`),
  rule(String.raw`(?:eine[rn]?|ne)\s+halben?\s+stunde|halbstündige?`, "half an hour"),
  rule(String.raw`anderthalb|eineinhalb`, "1.5"),
  rule(String.raw`(?:ein|n)\s+paar\s+(?=stunden|minuten)`, "a few "),
  rule(String.raw`(?:unter|weniger\s+als|kürzer\s+als|höchstens|maximal|max|bis\s+zu|nicht\s+(?:mehr|länger)\s+als)\s+(${COUNT}|einer?)\s*(?=stunden?|minuten|h\b|std|min)`, (_, count = "") => `under ${numberOf(count)} `),
  rule(String.raw`(${COUNT}|eine[rn]?)\s*(stunden?|std|minuten?)`, (_, count = "", unit = "") => `${numberOf(count)} ${/^m/i.test(unit) ? "minutes" : "hours"}`),
  rule("stunden?", "hours"),
  rule("minuten?", "minutes"),
  rule(String.raw`(?<=(?:minutes|hours|hour)\s+)(?:am\s+stück|pro\s+(?:runde|sitzung|abend|tag)|runden)`, "sessions"),
  rule(String.raw`(?<=hours\s+)(?:durch|lang|dauert|dauern)`, "long"),
  rule(String.raw`(?:spielt|spielen)\s+in\s+den\s+${DECADE}|in\s+den\s+${DECADE}\s+(?:spielt|spielen)`, (_, a = "", b = "", c = "", d = "") => `set in the ${inTens(a || c, b || d)}`),
  rule(String.raw`(anfang|mitte|ende)\s+der\s+${DECADE}`, (_, part = "", tens = "", name = "") => `${{ anfang: "from the early", mitte: "from the mid" }[part.toLowerCase()] ?? "from the late"} ${inTens(tens, name)}`),
  rule(String.raw`(?:aus|von|in)\s+(?:den|der)\s+${DECADE}|der\s+${DECADE}`, (_, a = "", b = "", c = "", d = "") => `from the ${inTens(a || c, b || d)}`),
  rule(DECADE, (_, tens = "", name = "") => inTens(tens, name)),
  rule(String.raw`(?:von|zwischen|aus)\s+(${YEAR})\s*(?:bis|und|-|–)\s*(${YEAR})`, "from $1 to $2"),
  rule(String.raw`(?:seit|ab)\s+(?=${YEAR})`, "since "),
  rule(String.raw`nach\s+(?=${YEAR})`, "after "),
  rule(String.raw`vor\s+(?=${YEAR})`, "before "),
  rule(String.raw`bis\s+(?=${YEAR})`, "until "),
  rule(String.raw`(?:aus|von)\s+(?:dem\s+jahr\s+)?(?=${YEAR})`, "from "),
  rule(String.raw`(?:(?:aus|von)\s+)?diese[sm]\s+jahr`, "from this year"),
  rule(String.raw`(?:(?:aus|von)\s+(?:dem\s+)?)?letzte[snm]\s+jahr`, "from last year"),
  rule(String.raw`(?:(?:aus|von)\s+)?(?:den|der)\s+letzten\s+(${COUNT})\s+jahren?`, (_, count = "") => `from the last ${numberOf(count)} years`),
  rule(String.raw`(?:über(?:s|\s+das)|im)\s+internet`, "over the internet"),
  rule(String.raw`im\s+browser`, "in the browser"),
];

const numberOf = (count: string): string => COUNTS[count.toLowerCase()] ?? (/^ein/i.test(count) ? "1" : count.replace(",", "."));
