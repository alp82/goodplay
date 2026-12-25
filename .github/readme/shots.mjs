// Takes the README's pictures of the site: its own pages with invented games, whose covers are drawn in covers.mjs. No real game is in reach.
// npm run db:test && node .github/readme/shots.mjs
// It builds the site first. GOODPLAY_BUILT names a build that is there already.
import { execFileSync, spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import { join, resolve } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";
import { connect, dropDatabase, withDatabase } from "../../core/db/client.ts";
import { addressOfSite, copyMadeUpCatalog } from "../../test/support/made-up.ts";
import { COPY, madeUpPlanet } from "../../test/support/planet.ts";
import { TEST_SERVER, TEST_SETTINGS } from "../../test/support/server.ts";
import { coverOf, NAMES, TALL, WIDE } from "./covers.mjs";

/** What is on each picture: the address, the title of the games that somebody loves, how tall the window is, and how much of it is shown: nothing cut in half at the end, and no score. */
const SHOTS = {
  "by-feel": { path: "/feel/words/feelings", tall: 900, shown: 664 },
  "all-games": { path: "/games", tall: 1040, shown: 720 },
  "for-you": { path: "/for-you", loved: ["Moth Garden", "Skerry Light", "Zeppelin Weather", "Gull's Errand", "Hexagonal Bees"], tall: 1300, shown: 718 },
};
const ACROSS = 1280;
const FACE = `@font-face{font-family:"Mona Sans";font-weight:200 900;font-stretch:75% 125%;src:url(data:font/woff2;base64,${readFileSync("app/fonts/mona-sans-latin.woff2").toString("base64")})}`;
const only = process.argv.slice(2);
Object.assign(process.env, TEST_SETTINGS);

// Inside the project, or the server doesn't find its packages.
mkdirSync("node_modules/.cache", { recursive: true });
const folder = mkdtempSync(resolve("node_modules/.cache/readme-"));
const built = process.env.GOODPLAY_BUILT ?? join(folder, "build");
if (!process.env.GOODPLAY_BUILT) execFileSync("node_modules/.bin/react-router", ["build"], { env: { ...process.env, GOODPLAY_BUILD: built, NODE_ENV: "production" }, stdio: ["ignore", "ignore", "inherit"] });

const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist"] });
const easel = await browser.newPage({ viewport: { width: WIDE, height: TALL }, deviceScaleFactor: 1.76 });
const drawn = [];
for (const name of NAMES) {
  await easel.setContent(`<style>${FACE}body{margin:0}</style>${coverOf(name)}`);
  await easel.evaluate(() => document.fonts.ready);
  drawn.push(await easel.screenshot());
}
await easel.close();

const database = await copyMadeUpCatalog(TEST_SERVER);
const sql = connect(withDatabase(TEST_SERVER, database), { max: 2 });
await madeUpPlanet(sql);
const games = await sql`select id, igdb_id as igdb, name from games`;
const nameOf = new Map(games.map(({ igdb, name }) => [igdb, name]));
/** What IGDB's server is on the real site. A game without a cover of its own, and each copy of one, gets another in other colors. */
const pictures = createServer(async (request, response) => {
  const igdb = Number(/madeup(\d+)\.jpg/.exec(request.url)?.[1] ?? 0);
  const copy = Math.floor(igdb / COPY);
  const own = NAMES.indexOf(nameOf.get(igdb % COPY));
  const at = own < 0 || copy > 0 ? (igdb * 7 + copy * 5) % NAMES.length : own;
  const picture = sharp(drawn[at]).modulate({ hue: copy * 47 });
  const bytes = await picture.resize(request.url.includes("2x") || request.url.includes("1080") ? 528 : 264).jpeg({ quality: 92 }).toBuffer();
  response.writeHead(200, { "content-type": "image/jpeg", "content-length": bytes.length }).end(bytes);
});
await new Promise((done) => pictures.listen(0, "127.0.0.1", done));

const port = 15_490;
const server = spawn(process.execPath, ["app/serve.ts", built], {
  env: { ...process.env, NODE_ENV: "production", HOST: "127.0.0.1", PORT: String(port), DATABASE_URL: await addressOfSite(sql), GOODPLAY_DATABASE: "", GOODPLAY_PLANET: join(folder, "planet"), GOODPLAY_PICTURES: join(folder, "pictures"), GOODPLAY_PICTURES_FROM: `http://127.0.0.1:${pictures.address().port}` },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  let said = "";
  await new Promise((done, fail) => {
    server.stdout.on("data", (text) => /sheets are new[\s\S]*words are in order|words are in order[\s\S]*sheets are new/.test((said += text)) && done());
    server.once("exit", () => fail(new Error(`The server doesn't start: ${said}`)));
  });
  await Promise.all(Object.entries(SHOTS).filter(([name]) => only.length === 0 || only.includes(name)).map(async ([name, { path, loved = [], tall, shown }]) => {
    const context = await browser.newContext({ viewport: { width: ACROSS, height: tall }, deviceScaleFactor: 2, reducedMotion: "reduce" });
    const own = loved.map((title) => ({ id: Number(games.find((game) => game.name === title).id), verdict: "loved", at: 1 }));
    if (own.length > 0) await context.addInitScript((form) => localStorage.setItem("goodplay.taste", form), JSON.stringify({ goodplay: "taste", version: 1, games: own, traits: {} }));
    const page = await context.newPage();
    await page.goto(`http://127.0.0.1:${port}${path}`);
    // The notice and the signs beside scores belong to pages where somebody could believe them.
    await page.addStyleTag({ content: ".made-up-notice { display: none !important }" });
    await page.waitForTimeout(6000);
    await sharp(await page.screenshot({ clip: { x: 0, y: 0, width: ACROSS, height: shown } })).resize(1920).webp({ quality: 82 }).toFile(join(import.meta.dirname, `${name}.webp`));
    await context.close();
  }));
} finally {
  server.kill();
  pictures.close();
  await browser.close();
  await sql.end();
  await dropDatabase(TEST_SERVER, database);
  rmSync(folder, { recursive: true, force: true });
}
