# GoodPlay with AI

Open `/use-with-ai`, copy the address into a remote MCP client, and sign in to GoodPlay in the browser it opens. Finish sign-up in that same browser. Check the destination before allowing access. An app chooses its own name. Disconnect it on `/account`.

Each time an app connects, GoodPlay shows only the permissions it asks for. They start checked, even if you gave the app fewer permissions last time. Uncheck either one to leave it out. With nothing checked, **Allow access** is disabled. Only pressing **Allow access** grants the checked permissions, replacing any previous ones. **Cancel** leaves existing access unchanged.

## What an app can do

- `find_games` looks up 1 to 50 names, or IGDB or verified Steam IDs, in order. A year and platform move likely matches up. Ask about ambiguous games. An unknown ID never falls back to a name.
- `read_list` needs `list:read`. It gives opinions and states in game ID order. Send the previous page's `next` as `after` until it is null.
- `save_games` needs `list:write`. Supply a fresh batch UUID and 1 to 50 games. Each needs a GoodPlay ID and an opinion or state, or both. The first valid row per game counts. No rating follows from ownership or time played. Agree on any scale first.
- `undo_save` needs `list:write` and that batch UUID. Each word has its own revision. When a later opinion or state would be lost, undo leaves it alone.

“From Steam” stays private to the player. An app sees no membership, hours or import dates. An opinion or state saved by an app moves a game to its usual group. Undo reveals its original hours again if the import is still there and no other word remains.

One transaction locks the grant and the list, takes the words through the same code as a device and keeps the receipt. Within 24 hours a retry gets the original result. Cleanup runs every ten minutes on a running site and during upkeep. After expiry only the hash identifying an already used batch remains for that grant. Reconnecting the same registered client keeps the receipts but replaces every credential. Disconnecting or ending the permission deletes the receipts and hashes. A new client ID has no access to the old saves.

## What to check before going online

1. The [normal deployment](going-online.md) runs migration 024 in upkeep before the new site starts. Upkeep applies missing files by name, so it can go straight from 022 to 024. The four new tables have the same site permissions as sessions and stay out of account-only backups. [Whole database restores](going-online.md#rarely) must clear all four tables before serving traffic.
2. Keep the existing `GOODPLAY_URL` (one public HTTPS origin), `GOODPLAY_SECRET` and at least one sign-up method. The site image already trusts the proxy’s `X-Forwarded-For`. Coolify routes the whole domain. A custom proxy must also pass `/mcp`, `/oauth/*`, `/.well-known/oauth-protected-resource`, `/.well-known/oauth-protected-resource/mcp` and `/.well-known/oauth-authorization-server` through to the site. Keep the Authorization header and send Content-Length on POST. Disable caching and logging of query strings, headers and bodies at the proxy, database and monitoring services.
3. Test sign-up, read-only consent, save, renewal and disconnect with each hosted app. A client may send a different Origin to `/mcp` with its bearer token. No credentialed cross-origin browser access is enabled. Streamable HTTP returns one JSON response and does not offer subscriptions. No client settings are changed by the test suite.

## Review

[OAuth](../core/accounts/oauth.ts) uses Better Auth for the GoodPlay session through the [routes](../app/routes/mcp.ts). The small authorization server has one resource and two permissions. Dynamic registration avoids fetching client-supplied metadata. A canonical HTTPS or loopback HTTP callback has no query or fragment. Loopback addresses can omit the root slash and can change port at authorization. App names may include colons. Extra grant types are ignored. The token exchange always requires the exact authorized address. The only native scheme accepted is the exact Cursor desktop callback. The browser brings an opaque cookie through sign-in. Only a same-origin POST can answer consent, and the transaction locks and checks the signed-in session.

Codes last two minutes and need S256 PKCE. Redeeming a code twice revokes its tokens. Authorization and code exchange require the exact MCP resource. Renewal may omit it. Access lasts 15 minutes. A rotating refresh token expires after seven idle days. A permission has no fixed end.

For 30 seconds after renewal, the immediately preceding refresh token can recover a lost answer until the new access token is first used. First use clears the random salt needed to repeat the answer. If another window of the same app sends that refresh token during the remaining seconds, GoodPlay refuses it with `invalid_grant` and keeps the permission and undo history. The app should use the credentials from the first window. After 30 seconds, reusing that token ends the permission. Older tokens in the same family always end it. A retry never moves the deadline.

Signing out elsewhere, removing a sign-in method, changing a password or joining accounts revokes apps. Ordinary sign-out keeps them. Deleting the account cascades.

## Limits

These are starting budgets for a small site. Hosted apps can share one network across many people.

- Allow 600 registrations per network each hour (ten per minute on average), 30,000 across all networks. It takes 50 networks at their limit to fill that budget. A single warning at 24,000 reports just the count and limit. Unused registrations expire after 24 hours. Starting consent reserves at least 32 minutes for sign-in, approval and code exchange. A successful exchange extends registration to 90 days. Each account can approve 20 connections an hour.
- Allow 300 authorization and consent requests per network in 15 minutes. Token checks come first on the token and MCP endpoints. Only missing or rejected credentials count toward the network allowance of 1,200 failures in five minutes. Allow 12 renewals per permission in 15 minutes, enough for concurrent clients and retries during one access token lifetime.
- Allow 300 requests and 1,000 game searches per account in five minutes. Allow 3,000 saved rows per hour, enough for a whole list. Reserve 60 undos per hour separately so every full batch can be taken back. All apps on one account share those budgets.
- The MCP line holds 64 requests with 12 in progress, independent of the page and list queues. Inside it each account can have two tool calls running or waiting across all apps. One runs at a time. A tool holds its turn until the work finishes, fails or times out, even if the caller disconnects. Additional calls get HTTP 429 and a two-second retry delay before they spend any search or save allowance. Retry with the same batch ID. Tool work uses at most a quarter of the site database pool (at least one connection).

See [the MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [the TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/serving/http) and [Better Auth's provider](https://better-auth.com/docs/plugins/oauth-provider). Run `npx vitest run test/mcp.test.ts` with the test database running.
