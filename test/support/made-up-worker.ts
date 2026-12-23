import { parentPort, threadId } from "node:worker_threads";
import type { FromWorker, ToWorker } from "../../app/calculating/crew.ts";

/** What a test can have this worker do, in place of the real one. */
export type Told =
  | { do: "tell where" | "wait to be stopped" | "end" | "fail" | "crash" }
  | { do: "say"; text: string }
  /** Works without hearing anything until the test lets go. The second number says that it has begun. */
  | { do: "work"; until: Int32Array };

const say = (message: FromWorker) => parentPort!.postMessage(message);
const SECRET = "The query was about game 4711";
let stopped = () => {};

async function obey(told: Told): Promise<unknown> {
  switch (told.do) {
    case "tell where":
      return threadId;
    case "wait to be stopped":
      return new Promise((resolve) => (stopped = () => resolve("stopped")));
    case "end":
      return process.exit(1);
    case "fail":
      throw new TypeError(SECRET);
    case "crash":
      setImmediate(() => {
        throw new RangeError(SECRET);
      });
      return new Promise(() => {});
    case "say":
      return console.log(told.text);
    case "work":
      Atomics.store(told.until, 1, 1);
      Atomics.wait(told.until, 0, 0);
      return "done";
  }
}

parentPort!.on("message", (message: ToWorker) => {
  if (message === "stop") return stopped();
  obey(message.question as Told).then((answer) => say({ answer }), (error: Error) => say({ failed: error.name }));
});
say("ready");
