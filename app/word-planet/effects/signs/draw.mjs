// Draws the signs of the groups as sprite sheets, and `sheets.json`, which says where each picture lies on them.
// npm run signs -- <checkout of github.com/patch-gg/pixelfx> [name ...]   (needs cwebp)
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { framesOf } from "./frames.mjs";
import { pngOf } from "./png.mjs";

const [checkout, ...only] = process.argv.slice(2);
if (!checkout) throw new Error("npm run signs -- <checkout of github.com/patch-gg/pixelfx> [name ...]");
const here = import.meta.dirname;
const list = join(here, "sheets.json");
const names = readdirSync(join(here, "drawn")).map((file) => file.replace(/\.js$/, "")).filter((name) => name !== "_lib").toSorted();
const said = JSON.parse(readFileSync(list, "utf8"));

/** A sheet is so wide at most, because older graphics cards take no wider one. */
const WIDEST = 2048;

// They are drawn in a copy, so that the checkout stays as it is.
const desk = mkdtempSync(join(tmpdir(), "goodplay-signs-"));
try {
  cpSync(join(resolve(checkout), "src/core"), join(desk, "src/core"), { recursive: true });
  cpSync(join(here, "drawn"), join(desk, "src/fx/signs"), { recursive: true });
  writeFileSync(join(desk, "package.json"), `{ "type": "module" }`);
  for (const name of only.length > 0 ? only : names) await draw(name);
} finally {
  rmSync(desk, { recursive: true, force: true });
}
const all = names.filter((name) => said[name]).map((name) => ` "${name}": ${JSON.stringify(said[name])}`);
writeFileSync(list, `{\n${all.join(",\n")}\n}\n`);

async function draw(name) {
  const { frames, order, w, h, x, y, fps, parts, area, groups, touches } = await framesOf(desk, name);
  const cols = Math.min(frames.length, Math.floor(WIDEST / w));
  const [png, webp] = [join(desk, `${name}.png`), join(here, `${name}.webp`)];
  writeFileSync(png, pngOf(frames, { w, h, cols }));
  const { status } = spawnSync("cwebp", ["-quiet", "-lossless", "-z", "9", "-exact", png, "-o", webp], { stdio: "inherit" });
  if (status !== 0) throw new Error("cwebp is missing, or refused the picture");
  said[name] = { area, groups, w, h, x, y, cols, fps, parts, order };
  console.log(name.padEnd(14), `${w} x ${h}`, `${frames.length} pictures`, `${(statSync(webp).size / 1000).toFixed(1)} kB`, touches ? "TOUCHES THE EDGE OF ITS SHEET" : "");
}
