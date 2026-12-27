import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { WORDS } from "../../app/feel/words.ts";
import { read, ROOT } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";
import { allTexts, type InterfaceText } from "../interface-texts.ts";

/** Measured: every longer text either explained the interface or was a credit. */
const MOST_WORDS = 12;
/** German takes a few more for the same. */
const MOST_WORDS_IN_GERMAN = 15;
/** What a text says when it is about how the page works and not about a game. */
const TELLING = [
  /(?<!-)\b(tap|click|press|pull|drag|swipe|scroll|hover|type)\b(?! on a cover)/i,
  /\bthe (bigger|smaller|larger|higher|more|closer)\b.*\bthe\b/i,
  /\b(you can|you may|allows? you|lets? you|here you|use (this|the|these)|in order to|so that you)\b/i,
  /\b(this|the) (page|wall|list|button|icon|heart|color|size) (is|shows?|means?|has|will|lets)\b/i,
  /(?<!-)\b(tipp|klick|drück|wisch|scroll)(e|st|en)?\b(?! auf ein Cover)/i,
  /\bje (größer|kleiner|höher|mehr|näher)\b.*\bdesto\b/i,
  /\b(hier kannst du|damit kannst du|lässt dich|ermöglicht)\b/i,
  /\bdiese[rs]? (Seite|Wand|Liste|Knopf|Zeichen|Herz|Farbe|Größe) (ist|zeigt|bedeutet|hat|lässt)\b/i,
  /\bto (change|remove|add|open|close|see|start|show|hide|undo) (it|them|this|a|the)\b/i,
];
/** "How the score works" is about the score, and the law asks for the other one. Both take sentences. */
const EXPLAINS = new Set(["app/texts/about.tsx", "app/texts/privacy.tsx"]);
/** The sources' terms ask for these words. */
const CREDIT = /not affiliated with or endorsed by|gehört nicht zu Valve/i;

export const FROM_BEFORE = "verify/texts-from-before.json";
const before = (): string[] => JSON.parse(read(FROM_BEFORE)) as string[];

const wordsOf = (text: string) => text.split(/\s+/).filter((word) => /[\p{L}\d…]/u.test(word)).length;
const isOurs = ({ file, text }: InterfaceText) => !EXPLAINS.has(file) && !CREDIT.test(text);

/** Texts that are too long or explain something, with what gave them away. */
export function explaining(): { text: InterfaceText; why: string }[] {
  return atLeast(150, "texts", allTexts()).filter(isOurs).flatMap((text) => {
    const words = wordsOf(text.text);
    const telling = TELLING.map((pattern) => pattern.exec(text.text)?.[0]).find(Boolean);
    if (telling) return [{ text, why: `explains the page ("${telling}")` }];
    const most = text.language === "de" ? MOST_WORDS_IN_GERMAN : MOST_WORDS;
    return words > most ? [{ text, why: `has ${words} words, and ${most} are the most` }] : [];
  });
}

const goneOf = (older: string[]) => {
  const now = new Set(explaining().map(({ text }) => text.text));
  return older.filter((text) => !now.has(text));
};

/** Takes the older texts out of the list that are gone. */
export function forgetGone(): void {
  const gone = new Set(goneOf(before()));
  if (gone.size === 0) return;
  writeFileSync(join(ROOT, FROM_BEFORE), `${JSON.stringify(before().filter((text) => !gone.has(text)), null, 2)}\n`);
  console.log(`${FROM_BEFORE}: ${gone.size} fewer`);
}

export const texts: Rule[] = [
  {
    says: "A page never explains how it works",
    mend: "Change the page so that it needs no sentence: a sign that everybody knows, or the thing itself (docs/look.md, “Nothing needs explaining”). Saying it shorter is not the point.",
    find: () => {
      const known = new Set(before());
      return explaining().filter(({ text }) => !known.has(text.text)).map(({ text, why }) => `${text.file}:${text.line} ${why}: ${text.text}`);
    },
  },
  {
    says: "The list of older texts has none that are gone",
    mend: "`npm run lint -- --update-baseline` takes them out. The list only gets shorter.",
    find: () => goneOf(before()).map((text) => `gone, or fine by now: ${text}`),
  },
  {
    says: "A word for a trait fits into the sentence on /feel",
    mend: "Two to four words that fit after “more”, without a comma (docs/look.md, “Finding a game by feel”).",
    find: () => atLeast(400, "words", [...WORDS.values()]).filter(({ text }) => /[,;:.!]/.test(text) || text.length > 45).map(({ key, text }) => `app/feel/words.ts: ${key} is “${text}”`),
  },
];
