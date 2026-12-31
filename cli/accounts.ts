import { readFileSync } from "node:fs";
import { restoreList, takeDown, BASE_PATH, readAccountSettings } from "../core/accounts/index.ts";
import { dirname } from "node:path";
import { backupName, dropOldBackups, KEEP_BACKUPS, restoreAccounts, writeAccounts } from "../core/accounts/backup.ts";

import { OUTSIDE_WAYS } from "../core/accounts/ways.ts";
import { readFlags, run } from "./run.ts";

const usage = `npm run accounts -- <what>

  unshare              Take down one shared list. Read its URL from standard input.
  restore-list         Restore a reviewed list. Read its URL from standard input.
  status               Which ways to sign in are set up, and what is missing for the others
  backup [file.gz]     Everybody with an account in one compressed file. Only you can read it.
                       Ours that are older than ${KEEP_BACKUPS} days are thrown away then.
  restore <file.gz>    Put accounts back that are missing. It also brings back people who
                       have deleted their account since, so read docs/accounts.md first.`;

readFlags([]);
const [what = "", file] = process.argv.slice(2);

if (what === "status") status();
else if (what === "unshare" || what === "restore-list") {
  const token = readFileSync(0, "utf8").trim().split("/").at(-1) ?? "";
  await run(async ({ sql, log }) => {
    if (what === "restore-list") {
      if (!(await restoreList(sql, token))) throw new Error("No eligible hidden list found.");
      return log("List restored.");
    }
    if (!(await takeDown(sql, token))) throw new Error("No active link found.");
    log("This list can no longer be shared.");
  });
}
else if (what === "backup") {
  await run(async ({ sql, log }) => {
    const path = file ?? `backups/${backupName()}`;
    const { accounts } = await writeAccounts(sql, path);
    log(`${accounts.toLocaleString("en")} accounts are in ${path}`);
    // An empty one may mean that something went wrong, and then the old ones are all there is.
    if (file || accounts === 0) return;
    for (const old of await dropOldBackups(dirname(path))) log(`Threw away ${old}, which was older than ${KEEP_BACKUPS} days`);
  });
} else if (what === "restore" && file) {
  await run(async ({ sql, log }) => {
    const { accounts, alreadyThere, missing } = await restoreAccounts(sql, file);
    log(`Put back ${accounts.toLocaleString("en")} accounts. ${alreadyThere.toLocaleString("en")} were there already and stay as they are.`);
    if (missing > 0) throw new Error(`${missing.toLocaleString("en")} list entries are about games that this catalog doesn't have.`);
  });
} else {
  console.log(usage);
  process.exit(what === "" ? 0 : 2);
}

/** Says nothing of the keys themselves. */
function status(): void {
  const settings = readAccountSettings();
  if (!settings) {
    console.log("There are no accounts: GOODPLAY_URL is a public address, and GOODPLAY_SECRET is not set.");
    return;
  }
  const homes = settings.home ? [settings.home] : ["http://localhost:15470", "http://127.0.0.1:15470"];
  console.log(`The site is at ${homes.join(" and ")}\n`);
  for (const way of OUTSIDE_WAYS) {
    const isSet = way === "steam" || settings[way] !== null;
    console.log(`${isSet ? "yes" : "no "}  ${way}${way === "steam" ? " needs no key" : isSet ? "" : `: set ${way.toUpperCase()}_CLIENT_ID and ${way.toUpperCase()}_CLIENT_SECRET`}`);
    if (way !== "steam") for (const home of homes) console.log(`       comes back to ${home}${BASE_PATH}/callback/${way}`);
  }
  const { mail } = settings;
  console.log(`${mail ? "yes" : "no "}  links by mail${!mail ? ": set SMTP_URL and MAIL_FROM" : "folder" in mail ? `, written to ${mail.folder} on this computer` : ""}`);
}
