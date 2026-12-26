const escaped = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/** For a shell, which takes everything between single quotes as it is. */
const quoted = (text: string): string => `'${text.replaceAll("'", `'\\''`)}'`;

/**
 * The command that runs this one test again, from its `titlePath()`.
 * Playwright holds the pattern against the file and all titles in one line, and
 * behind each title stand its tags. With the file before it and the end behind
 * it, no other test fits whose name only has this one in it.
 */
export function againOf([, project = "", ...titles]: string[]): string {
  const pattern = `${titles.filter(Boolean).map(escaped).join(" (@\\S+ )*")}( @|$)`;
  return `npx playwright test --project=${quoted(project)} -g ${quoted(pattern)}`;
}
