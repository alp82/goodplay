import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** It can't be done here, and nothing was written. */
export class ScaffoldError extends Error {}

export interface Change {
  path: string;
  isNew: boolean;
  text: string;
}

/** Works out every change in memory first, so that a scaffold writes all of its files or none. */
export class Plan {
  readonly #root: string;
  readonly #changes = new Map<string, Change>();

  constructor(root: string) {
    this.#root = root;
  }

  get changes(): Change[] {
    return [...this.#changes.values()];
  }

  read(path: string): string {
    const planned = this.#changes.get(path);
    if (planned) return planned.text;
    if (!existsSync(join(this.#root, path))) throw new ScaffoldError(`${path} is not there. If it has moved, correct scaffold/.`);
    return readFileSync(join(this.#root, path), "utf8");
  }

  create(path: string, text: string): void {
    if (this.#changes.has(path) || existsSync(join(this.#root, path))) throw new ScaffoldError(`${path} is there already.`);
    this.#changes.set(path, { path, isNew: true, text });
  }

  /** The text to replace has to stand in the file exactly once, or nobody knows which one was meant. */
  replace(path: string, found: string, by: string): void {
    const text = this.read(path);
    const times = text.split(found).length - 1;
    if (times !== 1) throw new ScaffoldError(`${path} should have ${JSON.stringify(found)} once, and has it ${times} times. Correct scaffold/.`);
    this.#changes.set(path, { path, isNew: this.#changes.get(path)?.isNew ?? false, text: text.replace(found, () => by) });
  }

  above(path: string, found: string, line: string): void {
    this.replace(path, found, `${line}\n${found}`);
  }

  write(): void {
    for (const { path, text } of this.changes) {
      mkdirSync(dirname(join(this.#root, path)), { recursive: true });
      writeFileSync(join(this.#root, path), text);
    }
  }
}
