// Draws the two pictures at the end of every page: a controller of our own in the dark, close up for a wide page and whole for a narrow one.
// They have light and shade only. The two colors come from .two-lights in app.css.
// node app/two-lights/draw.mjs [passes]   (some seconds with a graphics card. 40 passes are enough for a quick look)
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
import sharp from "sharp";

const PASSES = Number(process.argv[2] ?? 4000);
/** From where each is taken, what the eye looks at, and the rest as controller.glsl says. */
const PICTURES = {
  close: { size: [2400, 600], eye: [0, 1.9, -4.7], aim: [0, 0.25, 0], lens: 0.72, glow: 0.2, film: 2.6 },
  whole: { size: [1920, 552], eye: [0, 5.7, -6.6], aim: [0, 0, -0.42], lens: 0.8, glow: 0.52, film: 4.6 },
};
const beside = (name) => new URL(name, import.meta.url).pathname;

/** Runs in the browser: adds up all passes, and gives back the light of every pixel from the top. */
async function render({ shader, size: [width, height], eye, aim, lens, glow, passes }) {
  const gl = Object.assign(document.createElement("canvas"), { width, height }).getContext("webgl2");
  gl.getExtension("EXT_color_buffer_float");
  gl.getExtension("EXT_float_blend");
  const program = gl.createProgram();
  const add = (kind, source) => {
    const made = gl.createShader(kind);
    gl.shaderSource(made, source);
    gl.compileShader(made);
    if (!gl.getShaderParameter(made, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(made));
    gl.attachShader(program, made);
  };
  add(gl.VERTEX_SHADER, "#version 300 es\nvoid main() { gl_Position = vec4(gl_VertexID == 1 ? 3 : -1, gl_VertexID == 2 ? 3 : -1, 0, 1); }");
  add(gl.FRAGMENT_SHADER, shader);
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, width, height);
  const texture = gl.getParameter(gl.TEXTURE_BINDING_2D);
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  const at = (name) => gl.getUniformLocation(program, name);
  gl.uniform2f(at("size"), width, height);
  gl.uniform1f(at("lens"), lens);
  gl.uniform1f(at("glow"), glow);
  gl.uniform3f(at("eye"), ...eye);
  gl.uniform3f(at("aim"), ...aim);
  const pixel = new Float32Array(4);
  for (let pass = 0; pass < passes; pass++) {
    gl.uniform1i(at("pass"), pass);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // Reading waits for the card, so that it is never given too much at once.
    if (pass % 4 === 3) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.FLOAT, pixel);
  }
  const all = new Float32Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.FLOAT, all);
  if (gl.getError()) throw new Error("The graphics card gave up");
  return Array.from({ length: width * height }, (_, i) => all[((height - 1 - Math.floor(i / width)) * width + (i % width)) * 4] / passes);
}

/** As a film takes it: bright places come to white softly, and `film` is how much light it needs. A little chance keeps the haze from falling into steps. */
const develop = (light, film) => Math.min(255, (1 - Math.exp(-light * film)) ** 0.72 * 255 + Math.random());

const browser = await chromium.launch({ args: ["--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] });
const page = await browser.newPage();
const shader = readFileSync(beside("controller.glsl"), "utf8");
for (const [name, picture] of Object.entries(PICTURES)) {
  const light = await page.evaluate(render, { ...picture, shader, passes: PASSES });
  const [width, height] = picture.size;
  await sharp(Uint8Array.from(light, (one) => develop(one, picture.film)), { raw: { width, height, channels: 1 } }).webp({ quality: 78, effort: 6 }).toFile(beside(`${name}.webp`));
}
await browser.close();
