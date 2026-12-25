/**
 * The addresses that the planet itself has led to and that the page hasn't
 * shown yet. There can be several: a slow page still shows the first one after
 * somebody has turned on and the planet has asked for the next.
 */
export class Led {
  #to: string[] = [];
  /** Where it has led last. */
  get last(): string | null {
    return this.#to.at(-1) ?? null;
  }
  leads(to: string): void {
    this.#to.push(to);
  }
  /** The page shows that address now. True when the planet has led there, and so is there already or further on. */
  shows(path: string): boolean {
    const at = this.#to.indexOf(path);
    this.#to = at < 0 ? [] : this.#to.slice(at + 1);
    return at >= 0;
  }
  /** The page rests at that address, so nothing is on its way there. Of what somebody took back at once it never shows anything. */
  rests(path: string): void {
    if (path === this.last) this.#to = [];
  }
}
