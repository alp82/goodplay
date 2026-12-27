import { execFileSync } from "node:child_process";

/** A name in both languages, as the German site has it. */
export interface GermanName {
  address: string;
  en: string;
  text: string;
}
interface Names {
  words: GermanName[];
  /** The shorter names that the sentence has. */
  said: GermanName[];
  groups: { en: string; text: string }[];
  areas: string[];
  rare: [address: string, text: string][];
}

const SAY = `
  const [{ WORDS }, { ROUND_OF_WORDS, LANDS }, { LOOK }, { RARE_NAMES }] = await Promise.all(["feel/words.ts", "word-planet/words.ts", "word-planet/groups.ts", "feel/rare-names.server.ts"].map((file) => import(process.cwd() + "/app/" + file)));
  process.stdout.write(JSON.stringify({
    words: ROUND_OF_WORDS.map(({ address, en, text }) => ({ address, en, text })), said: [...WORDS.values()].map(({ key, en, text }) => ({ address: key, en, text })),
    groups: LANDS.map(({ en, name }) => ({ en, text: name })), areas: Object.values(LOOK).map(({ name }) => name), rare: [...RARE_NAMES],
  }));`;
let names: Names | undefined;

/** What the German site calls everything of the search by feel. A process has one language, so another one says it. */
export const germanNames = (): Names => (names ??= JSON.parse(execFileSync(process.execPath, ["--input-type=module", "-e", SAY], { env: { ...process.env, GOODPLAY_LANGUAGE: "de" }, maxBuffer: 1e8 }).toString()) as Names);
