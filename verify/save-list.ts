import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { databaseUrl } from "../core/config.ts";
import { connect } from "../core/db/client.ts";
import { readList } from "../core/fingerprint/lists.ts";
import { ROOT } from "./files.ts";
import { TRAITS, type Traits } from "./guards/feel.ts";

/** Writes down which traits the list in place has, because GitHub has no real database to ask. It only reads there. */
const sql = connect(databaseUrl(), { max: 1 });
const { version, groups } = await readList(sql);
await sql.end();
const traits: Traits["traits"] = Object.fromEntries(groups.flatMap((group) => group.traits.map((trait) => [trait.address, trait.kind === "choices" ? trait.choices.map(({ key }) => key).join(" ") : ""])));
const lines = Object.entries(traits).map(([address, choices]) => `${JSON.stringify(address)}: ${JSON.stringify(choices)}`);
writeFileSync(join(ROOT, TRAITS), `{\n"version": ${JSON.stringify(version)},\n"traits": {\n${lines.join(",\n")}\n}\n}\n`);
console.log(`${TRAITS}: ${lines.length} traits of version ${version}`);
