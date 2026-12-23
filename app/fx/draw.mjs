// Draws the pixel effects as sprite sheets with one row, so that CSS alone can play them.
// node app/fx/draw.mjs <checkout of github.com/patch-gg/pixelfx> [name ...]   (needs ImageMagick for WebP)
import { spawnSync } from "node:child_process";
import { copyFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const root = resolve(process.argv[2]);
const out = new URL("./", import.meta.url).pathname;
const { loadEffect, renderFrames, canvas } = await import(pathToFileURL(join(root, "tools/lib/fxlib.mjs")));

// The colors of the wall: critics are blue, players are amber, and the room is violet.
const CRITICS = ["#1d2b4d", "#2f4a85", "#4d74c0", "#6f9bee", "#8db8ff", "#bcd6ff", "#e4eeff", "#ffffff"];
const PLAYERS = ["#4a2c06", "#7d4c0a", "#b87313", "#e59722", "#ffb43f", "#ffd083", "#ffedc9", "#ffffff"];
const ROOM = ["#261d32", "#43305e", "#6b52a0", "#8db8ff", "#c4dbff", "#f2f7ff", "#ffffff"];

const sheets = {
  // Two bursts in one: the critics' half of the ring throws blue, the players' half amber.
  burst: { id: "pickups/collect-burst", fps: 24, span: [0.04, 1.04], options: { palette: CRITICS, light: 0.35 }, right: { palette: PLAYERS, light: 0.35 } },
  // For a score that lands on a card: a hard hit, whose ring breaks into arcs. The halves have the same colors.
  impact: { id: "impacts/parry", fps: 30, span: [0.05, 0.85], options: { palette: CRITICS, light: 0.35 }, right: { palette: PLAYERS, light: 0.35 } },
  ghost: { id: "critters/ghost", fps: 15, options: { palette: ROOM, light: 0 } },
  // Somebody loves a game. pixelfx has no such effect, so this one is ours and lies beside this file.
  love: { id: "pickups/heart-burst", own: "heart-burst.js", fps: 30, span: [0.02, 0.76], options: { light: 0.4 } },
};
for (const { id, own } of Object.values(sheets)) if (own) copyFileSync(join(out, own), join(root, "src/fx", `${id}.js`));

const draw = (effect, options) => renderFrames(effect, { fps: 120, bg: "none", actor: false, options });
const only = process.argv.slice(3);
for (const [name, sheet] of Object.entries(sheets)) {
  if (only.length > 0 && !only.includes(name)) continue;
  const effect = await loadEffect(sheet.id);
  const run = draw(effect, sheet.options);
  const right = sheet.right && draw(effect, sheet.right);
  const [from, to] = sheet.span ?? [0, effect.meta.duration];
  const count = Math.round((to - from) * sheet.fps);
  const middle = effect.meta.origin[0];
  const frames = Array.from({ length: count }, (_, k) => {
    const at = Math.min(run.n - 1, Math.round((from + k / sheet.fps) * 120));
    const frame = run.frames[at].clear;
    if (right) for (let i = 0; i < run.w * run.h; i++) if (i % run.w >= middle) frame.set(right.frames[at].clear.subarray(i * 4, i * 4 + 4), i * 4);
    return frame;
  });
  let [x0, y0, x1, y1] = [run.w, run.h, 0, 0];
  for (const frame of frames) {
    for (let i = 0; i < run.w * run.h; i++) {
      if (frame[i * 4 + 3] <= 8) continue;
      const [x, y] = [i % run.w, Math.floor(i / run.w)];
      [x0, y0, x1, y1] = [Math.min(x0, x), Math.min(y0, y), Math.max(x1, x + 1), Math.max(y1, y + 1)];
    }
  }
  const [w, h] = [x1 - x0, y1 - y0];
  const strip = canvas(count * w, h, [0, 0, 0, 0]);
  frames.forEach((frame, k) => {
    for (let y = 0; y < h; y++) {
      const row = frame.subarray(((y + y0) * run.w + x0) * 4, ((y + y0) * run.w + x1) * 4);
      strip.data.set(row, (y * count * w + k * w) * 4);
    }
  });
  writeFileSync(`${out}${name}.png`, strip.png());
  spawnSync("magick", [`${out}${name}.png`, "-define", "webp:lossless=true", `${out}${name}.webp`], { stdio: "inherit" });
  rmSync(`${out}${name}.png`);
  console.log(name, { frames: count, fps: sheet.fps, width: w, height: h, originX: effect.meta.origin[0] - x0, originY: effect.meta.origin[1] - y0 });
}
