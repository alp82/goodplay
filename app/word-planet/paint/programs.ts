/** A program of the graphics side, and where it takes its values. */
export interface Program {
  own: WebGLProgram;
  at: (value: string) => WebGLUniformLocation | null;
}

/** Hands the texts over and asks nothing, so the browser can build it on the side. */
function begin(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const own = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const shader = gl.createShader(kind);
    if (!shader) throw new Error("No shader");
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    gl.attachShader(own, shader);
  }
  gl.linkProgram(own);
  return own;
}
/** Waits until it is built, and says what is wrong with it. */
function read(gl: WebGL2RenderingContext, own: WebGLProgram): Program {
  if (!gl.getProgramParameter(own, gl.LINK_STATUS)) {
    const wrong = (gl.getAttachedShaders(own) ?? []).map((shader) => gl.getShaderInfoLog(shader));
    throw new Error([gl.getProgramInfoLog(own), ...wrong].filter(Boolean).join("\n") || "program");
  }
  const places = new Map<string, WebGLUniformLocation | null>();
  const many = gl.getProgramParameter(own, gl.ACTIVE_UNIFORMS) as number;
  for (let k = 0; k < many; k += 1) {
    const name = gl.getActiveUniform(own, k)?.name.replace("[0]", "");
    if (name) places.set(name, gl.getUniformLocation(own, name));
  }
  return { own, at: (value) => places.get(value) ?? null };
}
/** Those that were begun before anybody needs them, by their texts. */
const ahead = new WeakMap<WebGL2RenderingContext, Map<string, WebGLProgram>>();
/** Milliseconds until it looks again whether one is built. */
const LOOKS_AGAIN = 8;

/** Builds all of these beside each other and beside the page, and is done when they are. `makeProgram` has them at once then. */
export async function buildAhead(gl: WebGL2RenderingContext, all: readonly (readonly [vertex: string, fragment: string])[]): Promise<void> {
  const sideways = gl.getExtension("KHR_parallel_shader_compile");
  const begun = new Map(all.map(([vertex, fragment]) => [vertex + fragment, begin(gl, vertex, fragment)]));
  ahead.set(gl, begun);
  // They are gone with the graphics card, also when it comes back.
  gl.canvas.addEventListener("webglcontextlost", () => ahead.delete(gl), { once: true });
  if (!sideways) return;
  for (const own of begun.values()) {
    while (ahead.get(gl) === begun && !gl.isContextLost() && !gl.getProgramParameter(own, sideways.COMPLETION_STATUS_KHR)) await new Promise((then) => setTimeout(then, LOOKS_AGAIN));
  }
}
export function makeProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): Program {
  const own = ahead.get(gl)?.get(vertex + fragment);
  ahead.get(gl)?.delete(vertex + fragment);
  return read(gl, own ?? begin(gl, vertex, fragment));
}

/** For what comes while the planet is already seen: gives the program once it is built, and null until then, so that no picture waits for it. */
export function programSoon(gl: WebGL2RenderingContext, vertex: string, fragment: string): () => Program | null {
  const own = begin(gl, vertex, fragment);
  const sideways = gl.getExtension("KHR_parallel_shader_compile");
  let done: Program | null = null;
  return () => {
    if (!done && (!sideways || gl.getProgramParameter(own, sideways.COMPLETION_STATUS_KHR))) done = read(gl, own);
    return done;
  };
}

/** A kind of thing that is drawn many times at once. */
export class Many {
  readonly data: Float32Array;
  /** How many numbers each of them takes. */
  readonly each: number;
  readonly most: number;
  /** How many corners the thing has that is drawn for each of them. */
  readonly corners: number;
  readonly #shape: WebGLVertexArrayObject;
  /** The same without corners, for what draws points. */
  readonly #bare: WebGLVertexArrayObject;
  readonly #buffer: WebGLBuffer;
  readonly #parts: number[];
  readonly #gl: WebGL2RenderingContext;
  count = 0;

  constructor(gl: WebGL2RenderingContext, { mesh, corners }: Mesh, parts: number[], most: number) {
    [this.#gl, this.#parts, this.most, this.corners] = [gl, parts, most, corners];
    this.each = parts.reduce((sum, part) => sum + part, 0);
    this.data = new Float32Array(most * this.each);
    [this.#shape, this.#bare, this.#buffer] = [gl.createVertexArray(), gl.createVertexArray(), gl.createBuffer()];
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.data.byteLength, gl.STREAM_DRAW);
    for (const shape of [this.#shape, this.#bare]) {
      gl.bindVertexArray(shape);
      for (const k of parts.keys()) {
        gl.enableVertexAttribArray(k + 1);
        gl.vertexAttribDivisor(k + 1, 1);
      }
    }
    gl.bindVertexArray(this.#shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
  }

  /** Brings all of them over, once in each picture. */
  bring(): void {
    if (this.count === 0) return;
    const gl = this.#gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, this.data, 0, this.count * this.each);
  }

  /** The next order draws them from this one on. */
  ready(from: number, isBare = false): void {
    const gl = this.#gl;
    gl.bindVertexArray(isBare ? this.#bare : this.#shape);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#buffer);
    let own = 0;
    for (const [k, part] of this.#parts.entries()) {
      gl.vertexAttribPointer(k + 1, part, gl.FLOAT, false, this.each * 4, (from * this.each + own) * 4);
      own += part;
    }
  }
}

/** What is drawn for each of many things: its corners as one strip. */
export interface Mesh {
  mesh: WebGLBuffer;
  corners: number;
}
export function plateOf(gl: WebGL2RenderingContext): Mesh {
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  return { mesh, corners: 4 };
}
/** So many parts a cover has across and down where it has to bend. */
const BENDS = 6;
/** One cover as a strip that can bend. */
export function meshOf(gl: WebGL2RenderingContext): Mesh {
  const own: number[] = [];
  const at = (k: number) => (k / BENDS) * 2 - 1;
  for (let row = 0; row < BENDS; row += 1) {
    if (row > 0) own.push(-1, at(row));
    for (let col = 0; col <= BENDS; col += 1) own.push(at(col), at(row), at(col), at(row + 1));
    own.push(1, at(row + 1));
  }
  const mesh = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, mesh);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(own), gl.STATIC_DRAW);
  return { mesh, corners: own.length / 2 };
}
