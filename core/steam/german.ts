/** Small words that hardly a German sentence does without. */
const GERMAN = new Set("der die das den dem des ein eine einen einem einer eines und oder aber ist sind wird werden wurde hat haben du dein deine deinen deinem deiner dich dir ihr ihre ihren ihrem ihrer euch euer eure sie sich mit von vom zu zum zur im auf aus für über durch bei beim nach um als wie wenn nicht kein keine auch noch nur mehr kann können kannst musst muss es er wir ich uns unsere diesem dieser dieses diese gegen ohne bis alle allen".split(" "));
/** Those of the languages that share some of them: English, Dutch, Danish, Norwegian and Swedish. */
const OTHERS = new Set("the of and you your are with from to this that by at it its be or can their into where who when have has all new through het van een en de niet voor met op te zijn og på af till och att är som ett det med ikke".split(" "));
const LEAST = 2;

/**
 * Whether a text is German. Whoever asks Steam for German gets English where
 * the maker wrote nothing else, and nothing says so. Of 468 answers it takes
 * none in another language for German, and misses 4 in 270 that are German and
 * only a few words long.
 */
export function isGerman(text: string): boolean {
  const words = new Set(text.toLowerCase().match(/\p{L}+/gu));
  const german = words.intersection(GERMAN).size;
  return german >= LEAST && german > words.intersection(OTHERS).size;
}

/** What makers type to make words bold, and Steam shows as it is: `[b]…[/b]`, also with a space that a translator put in, `<i>…</i>`, and `**…**` around whole words. Other brackets are names and jokes. */
const OPENS = /(?:\[(?:[biu]|h[1-6])\]|<[biu]>)\s*/gi;
const CLOSES = /\s*(?:\[\/ ?(?:[biu]|h[1-6])\]|<\/[biu]>)/gi;
const STARS = /(?<![\p{L}\p{N}*])\*\*(?=[^\s*])([^*]+)(?<=\S)\*\*(?![\p{L}\p{N}*])/gu;

/** The words alone, as a page shows them. */
export const withoutMarks = (text: string): string => text.replace(OPENS, "").replace(CLOSES, "").replace(STARS, "$1").trim();
