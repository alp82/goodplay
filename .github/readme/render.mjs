// Draws the README's banner: a moving one, banner.avif, and one that stands still, banner.webp.
// node .github/readme/render.mjs           both, in about two minutes. It needs the Chromium of Playwright, and ffmpeg with SVT-AV1.
// node .github/readme/render.mjs 0 7 14    only pictures of these seconds, into node_modules/.cache/readme
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { extname, join } from "node:path";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const [here, root] = [import.meta.dirname, join(import.meta.dirname, "../..")];
const [RATE, SCALE, HANDS] = [30, 1.5, 6];
const folder = join(root, "node_modules/.cache/readme");
const only = process.argv.slice(2).map(Number);
rmSync(folder, { recursive: true, force: true });
mkdirSync(folder, { recursive: true });

const TYPES = new Map(Object.entries({ ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2" }));
const files = createServer((request, response) => {
  const path = join(root, new URL(request.url, "http://localhost").pathname);
  try {
    response.writeHead(200, { "content-type": TYPES.get(extname(path)) ?? "text/plain" }).end(readFileSync(path));
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((done) => files.listen(0, "127.0.0.1", done));

const browser = await chromium.launch();
async function open(scale) {
  const page = await browser.newPage();
  page.on("pageerror", (error) => { throw error; });
  await page.goto(`http://127.0.0.1:${files.address().port}/.github/readme/banner.html?scale=${scale}`);
  await page.waitForFunction(() => window.drawAt);
  return { long: await page.evaluate(() => window.LONG), draw: async (t) => Buffer.from((await page.evaluate((at) => window.drawAt(at), t)).split(",")[1], "base64") };
}

if (only.length > 0) {
  const { draw } = await open(SCALE);
  for (const t of only) writeFileSync(join(folder, `at-${t}.png`), await draw(t));
} else {
  const still = await open(SCALE);
  await sharp(await still.draw(0)).webp({ quality: 88 }).toFile(join(here, "banner.webp"));
  const many = still.long * RATE;
  let next = 0;
  await Promise.all(Array.from({ length: HANDS }, async () => {
    const { draw } = await open(SCALE);
    while (next < many) {
      const k = next;
      next += 1;
      writeFileSync(join(folder, `${String(k).padStart(4, "0")}.png`), await draw(k / RATE));
    }
  }));
  // Ten bits, or the night gets stripes. A lower `crf` than 54 weighs much more, and nobody sees it.
  const how = ["-c:v", "libsvtav1", "-crf", "54", "-preset", "3", "-svtav1-params", "tune=0", "-pix_fmt", "yuv420p10le", "-g", String(many)];
  execFileSync("ffmpeg", ["-y", "-v", "error", "-framerate", String(RATE), "-i", join(folder, "%04d.png"), ...how, "-f", "avif", "-loop", "0", join(here, "banner.avif")], { env: { ...process.env, SVT_LOG: "1" }, stdio: "ignore" });
}
await browser.close();
files.close();
