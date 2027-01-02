/**
 * The only way for the site to write into its log. A log is kept, copied and
 * read by others, so nothing in it says who asked, or what about.
 */
export const logLine = (line: string): void => console.log(isStructured(line) ? line : `${new Date().toISOString()} ${line}`);

/** Such a line has its time in it. With another one in front no program could read it. */
export const isStructured = (line: string): boolean => line.startsWith("{");

export interface StructuredLog {
  part: "site" | "upkeep";
  msg: string;
  rid?: string;
  method?: string;
  path?: string;
  status?: number | "left";
  ms?: number;
  step?: string;
  state?: string;
  counts?: Record<string, number>;
}

/**
 * Formats one structured JSON line ready for OpenObserve while keeping a plain
 * human-readable `msg` so logs stay useful without any external log tool.
 */
export function formatStructured(entry: StructuredLog, now = new Date()): string {
  const release = process.env.SOURCE_COMMIT?.slice(0, 7) || undefined;
  return JSON.stringify({
    t: now.toISOString(),
    project: "goodplay",
    ...(release ? { release } : {}),
    ...entry,
  });
}

/** Names only the kind of error and its place in the code. What the error itself says can hold an address, or the games that somebody asked for. */
export function logFailure(what: string, error: unknown): void {
  const why = describeFailure(error);
  console.error(`${new Date().toISOString()} ${what} failed: ${why}`);
}

export const describeFailure = (error: unknown): string => (error instanceof Error ? [error.name, ...codeOf(error), ...placeOf(error)].join(" ") : "unknown error");

/** Such as "57014" from the database, or "ECONNREFUSED". */
function codeOf(error: Error): string[] {
  const { code } = error as { code?: unknown };
  return typeof code === "string" && /^[A-Z0-9_]{2,40}$/.test(code) ? [code] : [];
}

/** The first line of the stack that is in our own code: "at findGames (search.ts:12)". */
function placeOf({ stack = "", message }: Error): string[] {
  // The message stands in front of the places and can have anything in it, so they are looked for behind it.
  const end = stack.lastIndexOf(message);
  const lines = end < 0 ? [] : stack.slice(end + message.length).split("\n").filter((line) => !/node_modules|node:/.test(line));
  const [, name, file] = lines.map((line) => /^\s+at (?:async )?(?:([\w.$<>]+) \()?.*?([\w.$-]+\.\w+:\d+):\d+\)?$/.exec(line)).find(Boolean) ?? [];
  return file ? [`at ${name ? `${name} (${file})` : file}`] : [];
}
