import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { createTransport } from "nodemailer";
import { isLocal } from "../config.ts";
import { logLine } from "../log.ts";
import type { Letter } from "./letters.ts";
import type { AccountSettings } from "./settings.ts";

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
  readonly #waiting: { write: () => Promise<Letter>; tries: number }[] = [];
  /** Mails that rest until they are tried again. The others go out meanwhile. */
  readonly #resting = new Map<NodeJS.Timeout, () => void>();
  #closing = false;
  #work: Promise<void> | null = null;

  constructor(send: Send, rests: readonly number[] = RESTS) {
    this.#send = send;
    this.#rests = rests;
  }

  add(write: () => Promise<Letter>): void {
    if (this.#waiting.length + this.#resting.size >= MOST_WAITING) return report("too many are waiting");
    this.#put(write, 0);
  }

  /** On shutdown use the time left for delivery, including requests still finishing. */
  hurry(): void {
    this.#closing = true;
    for (const [timer, retry] of this.#resting) {
      clearTimeout(timer);
      retry();
    }
  }

  async done(): Promise<void> {
    this.hurry();
    while (this.#work) await this.#work;
  }

  #put(write: () => Promise<Letter>, tries: number): void {
    this.#waiting.push({ write, tries });
    this.#work ??= this.#sendAll();
  }

  async #sendAll(): Promise<void> {
    // The page that asked for this mail is answered first.
    await wait(0);
    for (let next = this.#waiting.shift(); next; next = this.#waiting.shift()) await this.#deliver(next.write, next.tries);
    this.#work = null;
  }

  async #deliver(write: () => Promise<Letter>, tries: number): Promise<void> {
    try {
      await this.#send(await write());
    } catch (error) {
      const { code, responseCode = 0 } = error as { code?: string; responseCode?: number };
      const rest = this.#rests[tries];
      // From 500 on the service has said no for good.
      if (rest === undefined || responseCode >= 500) return report(code ?? (error instanceof Error ? error.name : "unknown error"));
      if (this.#closing) return this.#put(write, tries + 1);
      const retry = () => {
        this.#resting.delete(timer);
        this.#put(write, tries + 1);
      };
      const timer = setTimeout(retry, rest);
      this.#resting.set(timer, retry);
    }
  }
}

/** Without the error itself, because it holds the address. */
const report = (why: string) => logLine(`A mail could not be sent: ${why}`);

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
    logLine(`A mail is waiting: ${name}.html`);
  };
}
