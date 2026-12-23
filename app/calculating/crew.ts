import { Worker } from "node:worker_threads";

/** What goes to a worker: a question, or the word that nobody waits for the last one any more. */
export type ToWorker = { question: unknown } | "stop";
/** What comes back. An error is only its name, because its message can hold what was asked. */
export type FromWorker = "ready" | { answer: unknown } | { failed: string };

/**
 * Why there is no answer, as `name`:
 *
 * - Busy: too many others were waiting already
 * - TookTooLong, WorkerDied: the worker had to be replaced
 * - NoDatabase: it is too slow or away
 * - Left: whoever asked is gone
 * - anything else: what `describeFailure` says of the error in the worker
 */
export class NoAnswer extends Error {
  constructor(why: string) {
    super("There is no answer");
    this.name = why;
    // Where it was thrown says nothing. What went wrong was in the worker.
    this.stack = "";
  }

  /** The same question can be answered a moment later. */
  get isPassing(): boolean {
    return ["Busy", "TookTooLong", "WorkerDied", "NoDatabase"].includes(this.name);
  }
}

export interface CrewOptions {
  workers: number;
  /** So many questions wait at most. The next one is turned away at once. */
  waiting: number;
  /** So long a question may wait, and so long a worker may take for it, in milliseconds. */
  patience: number;
  /** Hears the name of what ended a worker. */
  onDeath?: (why: string) => void;
}

export interface Asking {
  /** Whoever asked is gone. */
  signal?: AbortSignal | undefined;
  /** The answer is kept for every visitor. It goes first and is never turned away, so there may only be a few of these. */
  isForAll?: boolean;
}

interface Job {
  question: unknown;
  resolve: (answer: unknown) => void;
  reject: (why: NoAnswer) => void;
  /** While it waits. */
  timer?: NodeJS.Timeout;
}

interface Member {
  worker: Worker;
  /** What it works on, also when nobody waits for it any more. */
  job: Job | null;
  /** While it works. */
  timer?: NodeJS.Timeout;
  /** It has everything that it needs to answer. */
  ready: boolean;
  /** It ends as soon as it has nothing to do. */
  leaving: boolean;
  /** What ended it. */
  why: string;
}

/** A worker that ends before it was ever ready would end again at once. The next one waits for so long. */
const TRY_AGAIN_AFTER = 1_000;
/** Megabytes. A worker mostly makes things that it needs for a moment. With as much room as Node gives by itself, it takes 100 MB more and is no faster. */
const ROOM_FOR_PASSING_THINGS = 12;

/**
 * A few worker threads behind a short queue. Each has one question at a time,
 * so a question that takes long holds up one worker and never the pages. What
 * they work out is in their own file.
 */
export class Crew {
  readonly #file: string | URL;
  readonly #options: CrewOptions;
  readonly #members = new Set<Member>();
  readonly #queue: Job[] = [];
  #closed = false;

  constructor(file: string | URL, options: CrewOptions) {
    this.#file = file;
    this.#options = options;
    for (let count = 0; count < options.workers; count += 1) this.#hire();
  }

  /** Whether another question would be turned away. */
  get isFull(): boolean {
    return this.#queue.length >= this.#options.waiting;
  }

  /** The answer, or a `NoAnswer`. Whoever leaves while they wait gives their place to the next one. */
  ask(question: unknown, { signal, isForAll = false }: Asking = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new NoAnswer("Left"));
      if ((this.isFull && !isForAll) || this.#closed) return reject(new NoAnswer("Busy"));
      const leave = () => this.#leave(job);
      const settled = () => {
        clearTimeout(job.timer);
        signal?.removeEventListener("abort", leave);
      };
      const job: Job = {
        question,
        resolve: (answer) => (settled(), resolve(answer)),
        reject: (why) => (settled(), reject(why)),
      };
      signal?.addEventListener("abort", leave);
      job.timer = this.#after(() => {
        this.#takeOut(job);
        job.reject(new NoAnswer("TookTooLong"));
      });
      if (isForAll) this.#queue.unshift(job);
      else this.#queue.push(job);
      this.#handOut();
    });
  }

  /** New workers for the old ones, as soon as each has finished what it does. For code that has changed. */
  renew(): void {
    for (const member of this.#members) {
      member.leaving = true;
      if (!member.job) void member.worker.terminate();
    }
  }

  async close(): Promise<void> {
    this.#closed = true;
    for (const job of this.#queue.splice(0)) job.reject(new NoAnswer("Busy"));
    await Promise.all([...this.#members].map(({ worker }) => worker.terminate()));
  }

  #hire(): void {
    const member: Member = { worker: new Worker(this.#file, { resourceLimits: { maxYoungGenerationSizeMb: ROOM_FOR_PASSING_THINGS } }), job: null, ready: false, leaving: false, why: "ended by itself" };
    this.#members.add(member);
    member.worker.on("message", (message: FromWorker) => this.#hear(member, message));
    member.worker.on("error", (error) => (member.why = error instanceof Error ? error.name : "unknown error"));
    member.worker.on("exit", () => this.#replace(member));
    // The server ends when it wants to, and not when its workers do.
    member.worker.unref();
  }

  #hear(member: Member, message: FromWorker): void {
    if (message === "ready") {
      member.ready = true;
    } else {
      const { job } = member;
      clearTimeout(member.timer);
      member.job = null;
      if ("answer" in message) job?.resolve(message.answer);
      else job?.reject(new NoAnswer(message.failed));
      if (member.leaving) return void member.worker.terminate();
    }
    this.#handOut();
  }

  #replace(member: Member): void {
    this.#members.delete(member);
    clearTimeout(member.timer);
    member.job?.reject(new NoAnswer("WorkerDied"));
    if (this.#closed) return;
    if (!member.leaving) this.#options.onDeath?.(member.why);
    if (member.ready || member.leaving) this.#hire();
    else setTimeout(() => this.#closed || this.#hire(), TRY_AGAIN_AFTER).unref();
  }

  #handOut(): void {
    for (const member of this.#members) {
      if (!member.ready || member.job || member.leaving) continue;
      const job = this.#queue.shift();
      if (!job) return;
      clearTimeout(job.timer);
      member.job = job;
      member.timer = this.#after(() => {
        member.why = "TookTooLong";
        job.reject(new NoAnswer(member.why));
        void member.worker.terminate();
      });
      member.worker.postMessage({ question: job.question } satisfies ToWorker);
    }
  }

  #leave(job: Job): void {
    this.#takeOut(job);
    for (const member of this.#members) if (member.job === job) member.worker.postMessage("stop" satisfies ToWorker);
    job.reject(new NoAnswer("Left"));
  }

  #takeOut(job: Job): void {
    const at = this.#queue.indexOf(job);
    if (at >= 0) this.#queue.splice(at, 1);
  }

  #after(tooLong: () => void): NodeJS.Timeout {
    return setTimeout(tooLong, this.#options.patience).unref();
  }
}
