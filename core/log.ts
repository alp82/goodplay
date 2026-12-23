/**
 * The only way for the site to write into its log. A log is kept, copied and
 * read by others, so nothing in it says who asked, or what about.
 */
export const logLine = (line: string): void => console.log(line);

/** Names only the kind of error. What the error itself says can hold an address, or the games that somebody asked for. */
export function logFailure(what: string, error: unknown): void {
  console.error(`${what} failed: ${error instanceof Error ? error.name : "unknown error"}`);
}
