// Draws the banner. Everything on it comes around after `LONG` seconds, so the last picture goes over into the first one.
import { AREA } from "./areas.js";
import { coverOf, NAMES } from "./covers.mjs";

export const LONG = 26;
const [W, H, R, EDGE] = [1280, 640, 1800, 364];
const [WIDE, TALL, GAP, APART] = [90, 120, 10, 52];
const NIGHT = "#17111f";

/** What stands on the edge, group after group: a word as on the site, the color of its area, the sign of its group, and its games from below. */
const GROUPS = [
  { word: "calm & cozy", area: "mood", sign: "feelings", games: [["Moth Garden", "Skerry Light", "Zeppelin Weather", "Purl Harbour"], ["Velvet Hours", "Untitled Lantern Project", "Gull's Errand"]] },
  { word: "adrenaline", area: "action", sign: "fighting", games: [["Hookline", "Marrow Deep", "Kart Kobolds"], ["Darker Nights", "The Falconer's Debt"]] },
  { word: "puzzles", area: "brains", sign: "puzzles", games: [["Orthogonal", "Two Doors Down", "Bluff & Bastion"], ["Nothing Known", "Brick Drop 40"]] },
  { word: "exploring", area: "world", sign: "exploring", games: [["Tidelock", "Ashfall Keep", "Inspector Grebe", "Soil & Circuit"], ["Hexagonal Bees", "Pressure Hull", "Lamp Black"]] },
];
let round = 0;
for (const group of GROUPS) {
  group.long = group.games[0].length * (WIDE + GAP) - GAP;
  group.middle = round + group.long / 2;
  round += group.long + APART;
}

const canvas = document.querySelector("canvas");
const scale = Number(new URLSearchParams(location.search).get("scale") ?? 1.5);
[canvas.width, canvas.height] = [W * scale, H * scale];
const ctx = canvas.getContext("2d");

const load = async (src) => { const image = new Image(); image.src = src; await image.decode(); return image; };
const font = [...new Uint8Array(await (await fetch("../../app/fonts/mona-sans-latin.woff2")).arrayBuffer())].map((byte) => String.fromCharCode(byte)).join("");
/** A picture in a picture brings its own letters along. */
const withFont = (svg) => svg.replace(/^<svg [^>]*>/, (head) => `${head.replace(">", ` width="${300 * 1.2}" height="${400 * 1.2}">`)}<style>@font-face{font-family:"Mona Sans";font-weight:200 900;font-stretch:75% 125%;src:url(data:font/woff2;base64,${btoa(font)})}</style>`);
const covers = new Map(await Promise.all(NAMES.map(async (name) => {
  const drawn = await load(`data:image/svg+xml,${encodeURIComponent(withFont(coverOf(name)))}`);
  const own = new OffscreenCanvas(WIDE * scale * 2, TALL * scale * 2);
  const paper = own.getContext("2d");
  paper.scale(scale * 2, scale * 2);
  paper.beginPath(); paper.roundRect(0, 0, WIDE, TALL, 6); paper.clip();
  paper.drawImage(drawn, 0, 0, WIDE, TALL);
  return [name, own];
})));
/** The sign of the site as it stands in its header: without the dark ground that a tab needs. */
const mark = (await (await fetch("../../app/mark.svg")).text()).replace(/<rect[^>]*>/, "").replace('viewBox="0 0 100 100"', 'viewBox="10 10 80 80" width="400" height="400"');
const logo = await load(`data:image/svg+xml,${encodeURIComponent(mark)}`);
await Promise.all(['840 60px "Mona Sans"', '500 60px "Mona Sans"'].map((face) => document.fonts.load(face, "Aa")));

/** The signs of the site, in the two colors of their area. On a sheet red and green say how much of each there is, and blue how much white. */
const INKS = { mood: [[0.74, 0.28, 1], [1, 0.42, 0.62]], action: [[1, 0.935, 0.136], [1, 0.34, 0.14]], brains: [[0.18, 1, 0.94], [1, 0.84, 0.3]], world: [[0.127, 1, 0.34], [0.2, 0.66, 1]] };
const SIGNS = "../../app/word-planet/effects/signs/";
const sheets = await (await fetch(`${SIGNS}sheets.json`)).json();
for (const group of GROUPS) {
  const blob = await (await fetch(`${SIGNS}${group.sign}.webp`)).blob();
  const image = await createImageBitmap(blob, { premultiplyAlpha: "none", colorSpaceConversion: "none" });
  const sheet = new OffscreenCanvas(image.width, image.height);
  const paper = sheet.getContext("2d");
  paper.drawImage(image, 0, 0);
  const all = paper.getImageData(0, 0, image.width, image.height);
  const [a, b] = INKS[group.area];
  for (let k = 0; k < all.data.length; k += 4) {
    const [r, g, white] = [all.data[k] / 255, all.data[k + 1] / 255, all.data[k + 2] / 255];
    const dark = 1 - Math.max(r, g, white);
    [0, 1, 2].forEach((c) => { all.data[k + c] = 255 * Math.min(1, a[c] * r + b[c] * g + white ** [1.3, 1.5, 1][c] + [0.0902, 0.0667, 0.1216][c] * dark); });
  }
  paper.putImageData(all, 0, 0);
  Object.assign(group, sheets[group.sign], { sheet });
}

const stars = Array.from({ length: 90 }, (_, k) => {
  const at = (step) => { const v = Math.sin((k + 1) * step) * 43758.5453; return v - Math.floor(v); };
  return { x: at(12.9898) * W, y: at(78.233) * H * 0.75, r: 0.5 + at(37.719) * 0.9, turns: 2 + (k % 4), from: at(93.98) * 6.28 };
});

/** Goes to a place on the edge, `along` pixels from its top, and stands upright there. */
function standing(along, up, draw) {
  ctx.save();
  ctx.translate(W / 2, EDGE + R);
  ctx.rotate(along / R);
  ctx.translate(0, -R - up);
  draw();
  ctx.restore();
}
const setFont = (size, weight = 840, stretch = "expanded") => { ctx.font = `${weight} ${size}px "Mona Sans"`; ctx.fontStretch = stretch; };
/** A word that follows the edge, letter by letter. */
function bent(word, along, down, size) {
  setFont(size);
  ctx.letterSpacing = "0px";
  const long = ctx.measureText(word).width;
  for (let k = 0; k < word.length; k += 1) {
    const before = ctx.measureText(word.slice(0, k + 1)).width - ctx.measureText(word[k]).width / 2;
    standing(along + ((before - long / 2) * R) / (R - down), -down, () => { ctx.textAlign = "center"; ctx.fillText(word[k], 0, 0); });
  }
}

function drawSky(t) {
  ctx.fillStyle = NIGHT;
  ctx.fillRect(0, 0, W, H);
  const air = ctx.createRadialGradient(W / 2, EDGE + R, R, W / 2, EDGE + R, R + 420);
  air.addColorStop(0, "#7a3fd06b"); air.addColorStop(0.35, "#5b2f9a3d"); air.addColorStop(1, "#17111f00");
  ctx.fillStyle = air;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#fff";
  for (const { x, y, r, turns, from } of stars) {
    ctx.globalAlpha = 0.28 + 0.24 * Math.sin((t / LONG) * turns * 2 * Math.PI + from);
    ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
  }
  ctx.globalAlpha = 1;
}
function drawPlanet() {
  const ground = ctx.createRadialGradient(W / 2, EDGE + R, R - 330, W / 2, EDGE + R, R);
  ground.addColorStop(0, "#17111f"); ground.addColorStop(0.55, "#231632"); ground.addColorStop(0.93, "#43286a"); ground.addColorStop(1, "#6a3fa8");
  ctx.fillStyle = ground;
  ctx.beginPath(); ctx.arc(W / 2, EDGE + R, R, 0, 7);
  ctx.save(); ctx.shadowColor = "#a45cff"; ctx.shadowBlur = 38 * scale; ctx.fill(); ctx.restore();
  const hair = ctx.createLinearGradient(0, 0, W, 0);
  hair.addColorStop(0, "#a45cff66"); hair.addColorStop(0.5, "#f0dcff"); hair.addColorStop(1, "#a45cff66");
  ctx.strokeStyle = hair; ctx.lineWidth = 2.2;
  ctx.beginPath(); ctx.arc(W / 2, EDGE + R, R, 0, 7); ctx.stroke();
}
function drawGames(turned) {
  for (const { word, area, games, middle } of GROUPS) {
    // From the middle of the picture, on the shorter way around.
    const from = ((((middle - turned) % round) + round * 1.5) % round) - round / 2;
    for (const far of [from - round, from, from + round]) {
      if (Math.abs(far) > W * 0.78) continue;
      games.forEach((row, up) => row.forEach((name, k) => {
        // The same angle for both rows, so that a tower stands straight.
        const along = far + (k - (row.length - 1) / 2) * (WIDE + GAP);
        standing(along, 8 + up * (TALL + GAP), () => {
          ctx.shadowColor = "#0b0712cc"; ctx.shadowBlur = 14 * scale; ctx.shadowOffsetY = 5 * scale;
          ctx.drawImage(covers.get(name), -WIDE / 2, -TALL, WIDE, TALL);
        });
      }));
      ctx.fillStyle = AREA[area];
      bent(word, far, 41, 38);
    }
  }
}
/** Each sign is there while its group is the one in the middle: it comes, stays and goes. */
function drawSign(t, turned) {
  // Its pixels are whole ones of the picture, and it stands on no cover.
  const [cell, foot] = [Math.max(1, Math.round(scale * 1.33)) / scale, EDGE - 8 - 2 * TALL - GAP - 4];
  for (const { middle, long, sheet, parts, order, fps, cols, w, h, x, y } of GROUPS) {
    const since = ((((turned - (middle - long / 2 - APART / 2)) % round) + round) % round) / (round / LONG);
    const until = (long + APART) / (round / LONG) - since;
    if (until < 0) continue;
    const [come, stay, go] = ["come", "stay", "go"].map((part) => parts[part]);
    const [step, last] = [Math.floor(since * fps + 1e-6), Math.floor((until - 0.001) * fps)];
    const [comes, goes, stays] = [come, go, stay].map(([a, b]) => b - a + 1);
    const at = step < comes ? come[0] + step : last < goes ? go[1] - last : stay[0] + ((step - comes) % stays);
    const picture = order[at];
    ctx.imageSmoothingEnabled = false;
    const [left, top] = [W / 2 - x * cell, Math.min(58, foot - (h - y - 3) * cell) - y * cell].map((v) => Math.round(v * scale) / scale);
    ctx.drawImage(sheet, (picture % cols) * w, Math.floor(picture / cols) * h, w, h, left, top, w * cell, h * cell);
    ctx.imageSmoothingEnabled = true;
  }
}
function drawName() {
  setFont(106, 860); ctx.letterSpacing = "-4px"; ctx.textAlign = "left"; ctx.fillStyle = "#fff";
  const [long, size, gap] = [ctx.measureText("GoodPlay").width, 92, 22];
  const left = (W - long - size - gap) / 2;
  ctx.drawImage(logo, left, 460, size, size);
  ctx.fillText("GoodPlay", left + size + gap, 543);
  setFont(44, 560, "normal"); ctx.letterSpacing = "0px"; ctx.textAlign = "center"; ctx.fillStyle = "#e6dcf2";
  ctx.fillText("Find your next game by how it feels", W / 2, 609);
}
/** It is a little darker where the name stands. */
function drawShade() {
  const shade = ctx.createRadialGradient(W / 2, 530, 20, W / 2, 530, 460);
  shade.addColorStop(0, "#120c1acc"); shade.addColorStop(0.6, "#120c1a66"); shade.addColorStop(1, "#120c1a00");
  ctx.save(); ctx.translate(W / 2, 530); ctx.scale(1, 0.3); ctx.translate(-W / 2, -530); ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H * 2); ctx.restore();
}

window.drawAt = (t) => {
  const turned = GROUPS[0].middle + (round * t) / LONG;
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawSky(t);
  drawPlanet();
  drawShade();
  drawGames(turned);
  drawSign(t, turned);
  drawName();
  return canvas.toDataURL("image/png");
};
window.LONG = LONG;
