import { spawn } from "node:child_process";

/** Written out, so that no alias and no default can ever bring in another one. */
export const MODEL = "claude-opus-5-6";
export const EFFORTS = ["low", "medium", "high", "xhigh"] as const;
export type Effort = (typeof EFFORTS)[number];

export interface Usage {
  /** Tokens that were written, thinking included. */
  written: number;
  /** What it would cost at list price. */
  dollars: number;
}

export type Reply =
  | { kind: "answer"; text: string; usage: Usage; limits: Limits | null }
  /** The account can't do more right now. */
  | { kind: "limit"; message: string }
  /** Nothing usable came back. It may work the next time. */
  | { kind: "failed"; message: string }
  | { kind: "stopped" };

export interface Limits {
  /** How full each limit of the account is, from 0 to 1, such as `seven_day`. */
  used: Record<string, number>;
  /** The plan is used up, and this call was paid for on top. */
  paidExtra: boolean;
  resetsAt: Date | null;
}

export interface Call {
  /** The `claude` program. */
  claude: string;
  /** The folder with the account's sign-in. */
  account: string;
  effort: Effort;
  /** The file with the writer's instructions. */
  instructions: string;
  prompt: string;
  /** An empty folder, so that nothing around the program finds its way into the answer. */
  folder: string;
  /** Ends the call. An `Error` as its reason makes it a failed one, anything else a stopped one. */
  signal: AbortSignal;
}

/** Asks once, with no tools, no settings and nothing remembered. */
export function askClaude(call: Call): Promise<Reply> {
  return new Promise((resolve) => {
    if (call.signal.aborted) return resolve(ended(call.signal));
    const child = spawn(call.claude, [
      "-p", "--model", MODEL, "--effort", call.effort, "--system-prompt-file", call.instructions,
      "--tools", "", "--strict-mcp-config", "--setting-sources", "", "--disable-slash-commands", "--no-session-persistence",
      "--output-format", "stream-json", "--verbose",
    ], { cwd: call.folder, env: environment(call.account), stdio: ["pipe", "pipe", "pipe"] });
    let output = "";
    let errors = "";
    child.stdout.setEncoding("utf8").on("data", (text: string) => (output += text));
    child.stderr.setEncoding("utf8").on("data", (text: string) => (errors = (errors + text).slice(-2000)));
    // A program that ends early closes its input, and what it said tells why.
    child.stdin.on("error", () => {});
    child.stdin.end(call.prompt);
    let force: NodeJS.Timeout | undefined;
    const stop = () => {
      child.kill("SIGTERM");
      force = setTimeout(() => child.kill("SIGKILL"), 3000);
    };
    call.signal.addEventListener("abort", stop, { once: true });
    const finish = (reply: Reply) => {
      clearTimeout(force);
      call.signal.removeEventListener("abort", stop);
      resolve(reply);
    };
    child.on("error", (error) => finish({ kind: "failed", message: `claude can't be started: ${error.message}` }));
    child.on("close", (code) => finish(call.signal.aborted ? ended(call.signal) : readReply(output, errors.trim() || `claude ended with ${code}`)));
  });
}

function ended(signal: AbortSignal): Reply {
  return signal.reason instanceof Error && signal.reason.name !== "AbortError" ? { kind: "failed", message: signal.reason.message } : { kind: "stopped" };
}

/** Only what the program needs. Settings of whoever started this must not reach it. */
function environment(account: string): NodeJS.ProcessEnv {
  const kept = Object.fromEntries(["HOME", "USER", "PATH", "LANG", "TZ"].flatMap((name) => (process.env[name] ? [[name, process.env[name]]] : [])));
  return {
    ...kept,
    CLAUDE_CONFIG_DIR: account,
    // It otherwise asks a smaller model for things on the side.
    ANTHROPIC_DEFAULT_HAIKU_MODEL: MODEL,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    CLAUDE_CODE_DISABLE_TERMINAL_TITLE: "1",
    DISABLE_AUTOUPDATER: "1",
  };
}

const LIMIT = /\bhit your [^{}\n]{0,40}\blimit\b|\busage limit\b|\blimit reached\b|\bout of (extra )?usage\b/i;

interface Event {
  type?: string;
  result?: unknown;
  is_error?: boolean;
  api_error_status?: number | null;
  total_cost_usd?: number;
  usage?: { output_tokens?: number };
  modelUsage?: Record<string, unknown>;
  rate_limit_info?: { status?: string; resetsAt?: number; isUsingOverage?: boolean; unifiedWindows?: Record<string, { utilization?: number }> };
}

/** Makes sense of what `claude` printed: one JSON object per line, the result at the end. */
export function readReply(output: string, otherwise: string): Reply {
  const events = output.split("\n").flatMap((line): Event[] => {
    try {
      const event = JSON.parse(line) as unknown;
      return typeof event === "object" && event !== null ? [event] : [];
    } catch {
      return [];
    }
  });
  const result = events.findLast((event) => event.type === "result");
  const info = events.findLast((event) => event.type === "rate_limit_event")?.rate_limit_info;
  const text = typeof result?.result === "string" ? result.result.trim() : "";
  const isAnswer = result !== undefined && result.is_error !== true && !(LIMIT.test(text) && !text.includes("{"));
  if (!isAnswer) {
    const message = short(text || otherwise);
    return { kind: LIMIT.test(message) || result?.api_error_status === 429 || info?.status === "rejected" ? "limit" : "failed", message };
  }
  const models = Object.keys(result.modelUsage ?? {});
  if (models.length !== 1 || models[0] !== MODEL) {
    return { kind: "failed", message: `Only ${MODEL} may answer, and this came from ${models.join(" and ") || "an unnamed model"}` };
  }
  const used = Object.fromEntries(Object.entries(info?.unifiedWindows ?? {}).flatMap(([name, { utilization }]) => (typeof utilization === "number" ? [[name, utilization]] : [])));
  return {
    kind: "answer", text,
    usage: { written: result.usage?.output_tokens ?? 0, dollars: result.total_cost_usd ?? 0 },
    limits: info ? { used, paidExtra: info.isUsingOverage === true, resetsAt: info.resetsAt ? new Date(info.resetsAt * 1000) : null } : null,
  };
}

const short = (text: string) => text.replace(/\s+/g, " ").slice(0, 200);
