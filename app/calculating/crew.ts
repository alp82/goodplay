import { Worker } from "node:worker_threads";

/** What goes to a worker: a question, or the word that nobody waits for the last one any more. */
export type ToWorker = { question: unknown } | "stop";
/** What comes back. An error is only its name, because its message can hold what was asked. */
export type FromWorker = "ready" | "has read" | { answer: unknown } | { failed: string };

/**
 * Why there is no answer, as `name`:
 *
 * - Busy: too many others were waiting already, or its place went to another network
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

/** Whether to ask again. The crew may be of the other language's build, whose `NoAnswer` is another class. */
export const canAskAgain = (error: unknown): boolean => error instanceof Error && (error as Partial<NoAnswer>).isPassing === true;

export interface CrewOptions {
  workers: number;
  /** So many questions wait at most. For the next one somebody is turned away. */
  waiting: number;
  /** So long a question may wait, and so long a worker may take for it, in milliseconds. */
  patience: number;
  /** Hears the name of what ended a worker. */
  onDeath?: (why: string) => void;
}

export interface Asking {
  /** Whoever asked is gone. */
  signal?: AbortSignal | undefined;
  /** The network that asks, so that none takes all places from the others. It is known here until there is an answer, and goes to no worker. */
  from?: string;
  /** The answer is kept for every visitor. It goes first and never gives way, so there may only be a few of these. */
  isForAll?: boolean;
}

interface Job {
  question: unknown;
  /** Null when it is for all visitors. */
  from: string | null;
  /** The question with the lowest number comes next, and of several the one that came first. */
  turn: number;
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
  /** What it needs came from the database, or there is none of it. Until then its answers can be that the database is away. */
  hasRead: boolean;
  /** It ends as soon as it has nothing to do. */
  leaving: boolean;
  /** What ended it. */
  why: string;
}

/** A worker that ends before it was ever ready would end again at once. The next one waits for so long. */
const TRY_AGAIN_AFTER = 1_000;
/**
 * Turns that a question waits for each one that its network has here already. So a network with all places
 * gets every second turn while others ask, and nobody is put off for ever.
 */
const TURNS_APART = 2;
/** Megabytes. A worker mostly makes things that it needs for a moment. With as much room as Node gives by itself, it takes 100 MB more and is no faster. */
const ROOM_FOR_PASSING_THINGS = 12;

/**
 * A few worker threads behind a short queue. Each has one question at a time,
 * so a question that takes long holds up one worker and never the pages. What
 * they work out is in their own file.
 *
 * One network may have every place while nobody else asks. When others come, it
 * gives places up until all have as many, and each gets its turn.
 */
export class Crew {
  readonly #file: string | URL;
  readonly #options: CrewOptions;
  readonly #members = new Set<Member>();
  readonly #queue: Job[] = [];
  /** So many questions have had their turn. */
  #turns = 0;
  #closed = false;

  constructor(file: string | URL, options: CrewOptions) {
    this.#file = file;
    this.#options = options;
    for (let count = 0; count < options.workers; count += 1) this.#hire();
  }

  /** Whether a question from this network would be turned away. */
  isFullFor(from: string): boolean {
    return this.#isFull && !this.#givesWayTo(from);
  }

  /** Whether every worker has read what it needs. */
  get hasRead(): boolean {
    return this.#members.size === this.#options.workers && [...this.#members].every((member) => member.hasRead);
  }

  get #isFull(): boolean {
    return this.#queue.length >= this.#options.waiting;
  }

  /** The answer, or a `NoAnswer`. Whoever leaves while they wait gives their place to the next one. */
  ask(question: unknown, { signal, from = "", isForAll = false }: Asking = {}): Promise<unknown> {
    return new Promise((resolve, reject) => {
      if (signal?.aborted) return reject(new NoAnswer("Left"));
      if (this.#closed || (!isForAll && this.isFullFor(from))) return reject(new NoAnswer("Busy"));
      const givesWay = !isForAll && this.#isFull && this.#givesWayTo(from);
      if (givesWay) this.#turnAway(givesWay, "Busy");
      const leave = () => this.#leave(job);
      const settled = () => {
        clearTimeout(job.timer);
        signal?.removeEventListener("abort", leave);
      };
      const job: Job = {
        question,
        from: isForAll ? null : from,
        turn: isForAll ? -1 : this.#turns + TURNS_APART * this.#placesOf(from),
        resolve: (answer) => (settled(), resolve(answer)),
        reject: (why) => (settled(), reject(why)),
      };
      signal?.addEventListener("abort", leave);
      job.timer = this.#after(() => this.#turnAway(job, "TookTooLong"));
      this.#queue.push(job);
      this.#handOut();
    });
  }

  /** New workers for the old ones, as soon as each has finished what it does. For code that has changed. */
  renew(): void {
    for (const member of this.#members) {
      if (member.leaving) continue;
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
    const member: Member = { worker: new Worker(this.#file, { resourceLimits: { maxYoungGenerationSizeMb: ROOM_FOR_PASSING_THINGS } }), job: null, ready: false, hasRead: false, leaving: false, why: "ended by itself" };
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
    } else if (message === "has read") {
      member.hasRead = true;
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
      const [job] = this.#queue.toSorted((one, other) => one.turn - other.turn);
      if (!job) return;
      this.#takeOut(job);
      this.#turns += 1;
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

  /** How many questions of a network wait or are worked on. */
  #placesOf(from: string): number {
    return [...this.#queue, ...[...this.#members].map(({ job }) => job)].filter((job) => job?.from === from).length;
  }

  /** The question that gives its place to one from this network: the last one of whoever has the most places, if they still have as many afterwards. */
  #givesWayTo(from: string): Job | undefined {
    const places = (job: Job) => (job.from === null ? 0 : this.#placesOf(job.from));
    const most = Math.max(...this.#queue.map(places));
    return most > this.#placesOf(from) + 1 ? this.#queue.findLast((job) => places(job) === most) : undefined;
  }

  #leave(job: Job): void {
    for (const member of this.#members) if (member.job === job) member.worker.postMessage("stop" satisfies ToWorker);
    this.#turnAway(job, "Left");
  }

  #turnAway(job: Job, why: string): void {
    this.#takeOut(job);
    job.reject(new NoAnswer(why));
  }

  #takeOut(job: Job): void {
    const at = this.#queue.indexOf(job);
    if (at >= 0) this.#queue.splice(at, 1);
  }

  #after(tooLong: () => void): NodeJS.Timeout {
    return setTimeout(tooLong, this.#options.patience).unref();
  }
}
