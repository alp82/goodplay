/**
 * Accounts, for the server of the pages. What a component needs comes from
 * `ways.ts`, which runs in the browser too, and what a backup needs from
 * `backup.ts`, which gets by without the library for signing in.
 */
export { type AccountDetails, Accounts, type Caller, isPassword, type Opened, type Returned, type Somebody } from "./accounts.ts";
export { BASE_PATH, LONGEST_PASSWORD, SHORTEST_PASSWORD } from "./auth.ts";
export { networkOf } from "./limits.ts";
export { readListQuestion, syncList } from "./list.ts";
export { Post, sendWith } from "./mail.ts";
export { type AccountSettings, originFor, readAccountSettings } from "./settings.ts";
export { Turns } from "./turns.ts";
export { clearTries } from "./tidy.ts";
export { clearApps } from "./tidy.ts";
export { type Grant, scopes } from "./oauth.ts";
export { batchList, entry, gameNumber, listPage } from "./batches.ts";
