import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createTransport } from "nodemailer";
import type { Letter } from "./letters.ts";
import { type AccountSettings, isLocal } from "./settings.ts";

type Send = (letter: Letter) => Promise<void>;

/** So many mails may wait, and so often one is tried. */
const [MOST_WAITING, RESTS] = [500, [2_000, 15_000]];

/**
 * Sends mails one after the other, and nobody waits for them: a page that took
 * longer for an address with an account would tell which ones have one. For the
 * same reason a letter is written here, and not while somebody waits.
 */
export class Post {
  readonly #send: Send;
  readonly #rests: readonly number[];
  readonly #waiting: (() => Promise<Letter>)[] = [];
  #work: Promise<void> | null = null;

  constructor(send: Send, rests: readonly number[] = RESTS) {
    this.#send = send;
    this.#rests = rests;
  }

  add(write: () => Promise<Letter>): void {
    if (this.#waiting.length >= MOST_WAITING) return report("too many are waiting");
    this.#waiting.push(write);
    this.#work ??= this.#sendAll();
  }

  /** Until every mail is on its way. */
  async done(): Promise<void> {
    while (this.#work) await this.#work;
  }

  async #sendAll(): Promise<void> {
    // The page that asked for this mail is answered first.
    await wait(0);
    for (let write = this.#waiting.shift(); write; write = this.#waiting.shift()) await this.#deliver(write);
    this.#work = null;
  }

  async #deliver(write: () => Promise<Letter>): Promise<void> {
    for (const rest of [...this.#rests, null]) {
      try {
        return await this.#send(await write());
      } catch (error) {
        if (rest === null) return report((error as { code?: string }).code ?? (error instanceof Error ? error.name : "unknown error"));
        await wait(rest);
      }
    }
  }
}

/** Without the error itself, because it holds the address. */
const report = (why: string) => console.error(`A mail could not be sent: ${why}`);

/** The mail service of a public site, or a folder on the computer of somebody who develops. */
export function sendWith(mail: NonNullable<AccountSettings["mail"]>): Send {
  if ("folder" in mail) return keepIn(mail.folder);
  // A password must not cross the internet in the open, whatever the address says.
  const requireTLS = !isLocal(new URL(mail.smtp).hostname);
  const transport = createTransport({ url: mail.smtp, requireTLS, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 20_000 });
  return async ({ to, subject, text, html }) => {
    await transport.sendMail({ from: mail.from, to, subject, text, html });
  };
}

function keepIn(folder: string): Send {
  let count = 0;
  return async ({ to, subject, text, html }) => {
    await mkdir(folder, { recursive: true, mode: 0o700 });
    count += 1;
    const name = join(folder, `${new Date().toISOString().replace(/[:.]/g, "-")}-${count}`);
    await writeFile(`${name}.txt`, `To: ${to}\nSubject: ${subject}\n\n${text}\n`, { mode: 0o600 });
    await writeFile(`${name}.html`, html, { mode: 0o600 });
    console.log(`A mail is waiting: ${name}.html`);
  };
}
