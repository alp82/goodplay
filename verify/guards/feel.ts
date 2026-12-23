import { WORDS } from "../../app/feel/words.ts";
import { BLEND_GROUP, BLENDS, partsOf } from "../../core/feel/blends.ts";
import { read } from "../files.ts";
import { atLeast, linesIn, type Rule } from "../guard.ts";

/** What the real list of traits has. `node verify/save-list.ts` writes it. */
export const TRAITS = "verify/traits.json";
export interface Traits {
  version: string;
  /** By address, with the choices of those that have some. */
  traits: Record<string, string>;
}

/** "feel.tension" or "world.places.ship" in quotes. */
const ADDRESS = /"([a-z][a-z0-9_]*(?:\.[a-z0-9_]+){1,2})"/g;
/** Looks like an address and is none: the browser's storage. */
const OTHER = new Set(["goodplay.taste"]);

function known(): Set<string> {
  const { traits } = JSON.parse(read(TRAITS)) as Traits;
  const addresses = Object.entries(traits).flatMap(([address, choices]) => [address, ...choices.split(" ").filter(Boolean).map((choice) => `${address}.${choice}`)]);
  return new Set([...atLeast(400, "traits", addresses), ...BLENDS.map(({ key }) => `${BLEND_GROUP.key}.${key}`)]);
}

/** The keys of a table by group, such as GROUPS in weights.ts. */
function groupsIn(file: string, table: string): { at: string; address: string }[] {
  const body = new RegExp(`const ${table}\\b[^=]*= \\{([^}]*)\\}`).exec(read(file))?.[1] ?? "";
  return atLeast(10, `groups in ${file}`, [...body.matchAll(/(\w+):/g)]).map((match) => ({ at: `${file}, ${table}`, address: match[1]! }));
}

const MEND = `Give it the address that the list has now. When the list itself has changed, write it down first: \`node verify/save-list.ts\` reads the one in place and writes ${TRAITS}.`;

export const feel: Rule[] = [
  {
    says: "Every trait, word and blend that the code names is in the list of traits",
    mend: MEND,
    find: () => {
      const list = known();
      const groups = new Set([...list].map((address) => address.split(".")[0]!));
      const named = [
        ...BLENDS.flatMap((blend) => partsOf(blend).map(({ address }) => ({ at: `core/feel/blends.ts, ${blend.key}`, address }))),
        ...[...WORDS.keys()].map((address) => ({ at: "app/feel/words.ts", address })),
        ...linesIn(/^(core\/(feel|taste)|app\/(feel|taste|components|routes))\/.*\.tsx?$/).flatMap(({ at, text }) => [...text.matchAll(ADDRESS)].map((match) => ({ at, address: match[1]! }))),
      ].filter(({ address }) => !OTHER.has(address));
      const lost = atLeast(1500, "names of traits", named).filter(({ address }) => !list.has(address));
      const lostGroups = [...groupsIn("core/feel/weights.ts", "GROUPS"), ...groupsIn("core/feel/ideas.ts", "READINESS")].filter(({ address }) => !groups.has(address));
      return [...new Set([...lost, ...lostGroups].map(({ at, address }) => `${at} names ${address}, which the list doesn't have`))];
    },
  },
];
