/** So many pieces of work may wait for one account, which is every page that somebody has open, and for all of them together. */
const [MOST_FOR_ONE, MOST_FOR_ALL] = [10, 200];

/** Work that takes turns: one piece at a time for each account, and only a few at a time altogether. The others wait. */
export class Turns {
  readonly #atOnce: number;
  readonly #perAccount: number;
  readonly #waiting: { account: string; start: () => void }[] = [];
  /** Whose turn it is. */
  readonly #now = new Set<string>();

  /** An optional tighter limit includes the job already running. */
  constructor(atOnce: number, perAccount = Infinity) {
    this.#perAccount = perAccount;
    this.#atOnce = atOnce;
  }

  /** Does the work when its turn has come. Null when too much is waiting already, and then it isn't done. */
  async take<T>(account: string, work: () => Promise<T>): Promise<T | null> {
    const theirs = this.#waiting.filter((one) => one.account === account);
    if (theirs.length + Number(this.#now.has(account)) >= this.#perAccount) return null;
    if (theirs.length >= MOST_FOR_ONE || this.#waiting.length >= MOST_FOR_ALL) return null;
    await new Promise<void>((start) => {
      this.#waiting.push({ account, start });
      this.#next();
    });
    try {
      return await work();
    } finally {
      this.#now.delete(account);
      this.#next();
    }
  }

  #next(): void {
    while (this.#now.size < this.#atOnce) {
      const place = this.#waiting.findIndex(({ account }) => !this.#now.has(account));
      if (place < 0) return;
      const { account, start } = this.#waiting.splice(place, 1)[0]!;
      this.#now.add(account);
      start();
    }
  }
}
