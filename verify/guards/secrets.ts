import { hostname, userInfo } from "node:os";
import { git, read, textFiles } from "../files.ts";
import { atLeast, type Rule } from "../guard.ts";

const KEYS: [what: string, pattern: RegExp][] = [
  ["a private key", /-----BEGIN [A-Z ]*PRIVATE KEY/],
  ["a key or a token", /\b(AKIA[0-9A-Z]{16}|sk-(?:ant|proj|live)-[\w-]{16,}|sk_live_\w{16,}|re_[A-Za-z0-9]{8}_\w{16,}|gh[pousr]_\w{30,}|github_pat_\w{30,}|xox[abp]-[\w-]{20,}|AIza[\w-]{35}|eyJ[\w-]{20,}\.eyJ[\w-]{20,}\.[\w-]{20,})/],
  // IGDB's and Steam's look like any other hexadecimal or short text, so the name before them has to tell.
  ["the value of a secret", /\b\w*(?:SECRET|TOKEN|PASSWORD|API_?KEY|CLIENT_ID)\w*["']?\s*[:=]\s*["']?(?=[\w-]*\d)(?=[\w-]*[a-z])[\w-]{16,}/i],
  ["a password in an address", /\b\w+:\/\/[^\s/:@"'`$]+:(?!goodplay@|few@|\$|…|<)[^\s/@"'`]{4,}@/],
];
const PLACES: [what: string, pattern: RegExp][] = [
  // Not after a dot or a word, which makes it a path on a website.
  ["a path on somebody's computer", /(?<![\w.])(?:\/home\/[a-z][\w.-]*|\/Users\/[A-Za-z][\w.-]*|[A-Z]:\\Users\\\w+)/],
  ["an address on a home network", /\b(?:192\.168|10\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01]))\.\d{1,3}\.\d{1,3}\b/],
  ["somebody's mail address", /\b[\w.+-]+@(?!example\.(?:com|org)\b|users\.noreply\.github\.com\b|[\w.-]+\.(?:test|example|invalid)\b)[a-z\d][a-z\d-]*(?:\.[a-z\d-]+)*\.[a-z]{2,}\b/i],
];
/** Written by a program or by the foundry of the typeface. */
const NOT_OURS = /^(package-lock\.json|app\/fonts\/OFL\.txt)$/;
/** The line that names the model in a commit, git's own way to write a repository, and where IGDB answers partners. */
const PUBLIC = /noreply@anthropic\.com|git@github\.com|partner@igdb\.com/g;

/** Who works on this computer. It is asked here and stands in no file. On GitHub it finds nobody. */
function whoIsHere(): [what: string, pattern: RegExp][] {
  const name = git("config", "user.name");
  // One word alone can also stand in a game's name or in a sentence.
  const names = [git("config", "user.email"), name?.includes(" ") ? name : null, userInfo().username, hostname()];
  return names.flatMap((one) => (one && one.length >= 5 && !/^(runner|root|ubuntu|local|admin)/.test(one) ? [["the name or address of whoever works here", new RegExp(`(?<![\\w/])${one.replaceAll(/\W/g, "\\$&")}(?!\\w)`, "i")] as [string, RegExp]] : []));
}

/** What a line gives away. The line itself is never quoted, or the report would spread it. */
const givenAway = (line: string, patterns: [string, RegExp][]) => patterns.filter(([, pattern]) => pattern.test(line.replace(PUBLIC, ""))).map(([what]) => what);

const MEND = "Take it out of the file, and out of the commit too when it is in one: `git commit --amend`, or `git rebase` for an older one. A key that was ever pushed has to be replaced. Values belong in .env.";

export const secrets: Rule[] = [
  {
    says: "No key, local path or personal address is in the repository",
    mend: MEND,
    find: () => {
      const patterns = [...KEYS, ...PLACES, ...whoIsHere()];
      return atLeast(100, "files", textFiles()).filter((file) => !NOT_OURS.test(file)).flatMap((file) =>
        read(file).split("\n").flatMap((line, index) => givenAway(line, patterns).map((what) => `${file}:${index + 1} holds ${what}`)),
      );
    },
  },
  {
    says: "No file for secrets is in the repository",
    mend: "Take it out with `git rm --cached`, and name it in .gitignore.",
    find: () => textFiles().filter((file) => /(^|\/)(\.env(\.(?!example$).*)?|.*\.(pem|key|p12)|id_(rsa|ed25519).*|credentials\.json)$/.test(file)).map((file) => `${file} is a file for secrets`),
  },
  {
    says: "None is in a commit that isn't on GitHub yet",
    mend: MEND,
    find: ({ base }) => {
      // What was pushed is public already. On GitHub itself the commits since the last push are looked at.
      const from = git("merge-base", "origin/main", "HEAD");
      const since = from && from !== git("rev-parse", "HEAD") ? from : base;
      const patterns = [...KEYS, ...PLACES, ...whoIsHere()];
      const commits = (git("rev-list", "--no-merges", `${since}..HEAD`) ?? "").split("\n").filter(Boolean);
      return commits.flatMap((commit) => {
        let file = "its message";
        const lines = (git("show", "--format=%B", "--unified=0", "--no-color", "--no-ext-diff", commit) ?? "").split("\n");
        const found = lines.flatMap((line) => {
          if (line.startsWith("+++ ")) file = line.slice(6);
          if (line.startsWith("+++ ") || (file !== "its message" && !line.startsWith("+")) || NOT_OURS.test(file)) return [];
          return givenAway(line, patterns).map((what) => `commit ${commit.slice(0, 7)}, ${file}: holds ${what}`);
        });
        return [...new Set(found)];
      });
    },
  },
];
