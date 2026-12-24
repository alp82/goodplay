import { makeProgram } from "../programs.ts";
import { NOISE_F, NOISE_V } from "./shaders.ts";

const [SIDE, LEVELS] = [512, 10];

/** Soft noise that repeats, with its slope, drawn once. */
export function noiseOf(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  const isFine = gl.getExtension("EXT_color_buffer_float") ?? gl.getExtension("EXT_color_buffer_half_float");
  gl.texStorage2D(gl.TEXTURE_2D, LEVELS, isFine ? gl.RGBA16F : gl.RGBA8, SIDE, SIDE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  const { own } = makeProgram(gl, NOISE_V, NOISE_F);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, SIDE, SIDE);
  gl.disable(gl.BLEND);
  gl.useProgram(own);
  const plain = gl.createVertexArray();
  gl.bindVertexArray(plain);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindVertexArray(null);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteVertexArray(plain);
  gl.deleteFramebuffer(frame);
  gl.deleteProgram(own);
  gl.generateMipmap(gl.TEXTURE_2D);
  return texture;
}
