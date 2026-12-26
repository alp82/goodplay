# Something that an account keeps

Read [accounts.md](../accounts.md) first. An account holds a number, an address, what somebody said about games and the [games they imported from Steam](../accounts.md#steam). Keep imports outside the taste form and the ordinary list reader.

**Copy from:** a corrected trait, from end to end: `account_leanings` in migration `008_accounts.sql`, `TraitChange` in `core/taste/changes.ts`, and `traits` in `core/accounts/list.ts`.

## Is it theirs to keep?

Store what somebody said on purpose. Never store what you worked out about them, when they came, or what they looked at. If the browser can keep it, let it.

## Steps

1. **It works without an account first.** The browser's copy in `app/taste/list.ts` is the one that pages use. *Done when* everything works signed out.
2. **Make the table** with a name that begins with `account_`. It refers to `accounts` with `on delete cascade`, and to nothing in the catalog, because no rebuild may touch it. The public site may write to it once it is in `WRITTEN_BY_SITE` in `core/db/rights.ts`. Each row has `changed_at` and `revision`, and null means "taken back". *Done when* the test "refer to nothing in the catalog" passes.
3. **Send it as changes**, one for each thing somebody did, through `core/taste/changes.ts` and `core/accounts/list.ts`. The later one counts. A question takes `MOST_AT_ONCE` of all kinds together, so it needs a place in `firstOf` too. *Done when* a test lets two devices change the same thing without knowing of each other, and both end the same.
4. **Go through every way a list can end up somewhere else:**
   - two accounts become one: `joinLists` in `core/accounts/join.ts`
   - what was taken back is gone after 90 days: `tidy.ts`
   - signing out empties the browser
   - deleting the account
5. **Put it into the backup** in `core/accounts/backup.ts`, for writing and for restoring. Games go in with their number at IGDB, because ours change when a catalog is built anew. Its table goes into `TABLES` in `core/backup/parts.ts`. *Done when* the test "brings everybody back" has it.
6. **Limit it.** A list has a most, and a question from one account has a rate: `limits.ts`.

## The rules that never bend

- The session alone says whose list it is. An account that is named in a question is never taken at its word.
- An address that nobody has confirmed opens, joins and makes no account.
- An answer to somebody who isn't signed in doesn't say whether an account exists, in its words, its status or its time.
- A browser changes a list only from our own pages. A connected app needs a separate write grant, checked again inside the list transaction. See [MCP](../mcp.md).

## Check

`npx vitest run test/accounts*.test.ts test/states.test.ts test/taste-store.test.ts test/taste-pages.test.ts`. They run the site's real addresses against made-up versions of Google, Discord, Steam and a mailbox.

## What went wrong before

| Mistake | Instead | Caught by |
|---|---|---|
| A clock that was hours off decided which word counts | The device says what time it has, and the difference is taken off | accounts-list |
| Something that was taken back came back from a device that was offline | A mark that stays for 90 days | accounts-list |
| Discord gives addresses that nobody has confirmed | They count as none | accounts-safety |
| A second tab had signed in as somebody else, and the first one changed the wrong account | A form says whose page it was on | accounts-list |
| A page of an older version stayed open, and dropped from the browser's list what it didn't know | Something new gets an entry of its own there, and says whose it is, because the older page doesn't remove it when somebody leaves | states |
| A new version of the site started while the old one was still answering | Try both on one database. An answer says what it has understood, and the rest waits | states |
| After a backup was restored, devices kept their older list | A restored list gets a higher revision | accounts-backup |
