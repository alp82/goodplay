# GoodPlay with AI

Open `/use-with-ai`, copy the address into a remote MCP client, and sign in to GoodPlay in the browser it opens. Finish sign-up in that same browser. Check the destination before allowing access. An app chooses its own name. Disconnect it on `/account`.

## What an app can do

- `find_games` looks up 1 to 50 names, or IGDB or verified Steam IDs, in order. A year and platform move likely matches up. Ask about ambiguous games. An unknown ID never falls back to a name.
- `read_list` needs `list:read`. It gives opinions and states in game ID order. Send the previous page's `next` as `after` until it is null.
- `save_games` needs `list:write`. Supply a fresh batch UUID and 1 to 50 games. Each needs a GoodPlay ID and an opinion or state, or both. The first valid row per game counts. No rating follows from ownership or time played. Agree on any scale first.
- `undo_save` needs `list:write` and that batch UUID. Each word has its own revision. When a later opinion or state would be lost, undo leaves it alone.

One transaction locks the grant and the list, takes the words through the same code as a device and keeps the receipt. Within 24 hours a retry gets the original result. Cleanup runs every ten minutes on a running site and during upkeep. After expiry only the hash identifying an already used batch remains for that grant. Disconnecting or replacing the grant drops even that. A new connection starts with new batch IDs.

## What to check before going online

1. Apply migration 024 through the normal deployment. The four new tables have the same site permissions as sessions and stay out of account backups.
2. Use a single public HTTPS origin in `GOODPLAY_URL`, a stable `GOODPLAY_SECRET`, the trusted proxy header and at least one working sign-up method. Forward `/mcp`, `/oauth/*`, both protected resource metadata paths and `/.well-known/oauth-authorization-server`. Disable caching and logging of query strings, headers and bodies at the proxy, database and monitoring services.
3. Test sign-up, read-only consent, save, renewal and disconnect with each hosted app. Browser clients calling directly from a different origin are refused. Server and desktop clients can use Streamable HTTP. No client settings are changed by the test suite.

## Review

[OAuth](../core/accounts/oauth.ts) uses Better Auth for the GoodPlay session through the [routes](../app/routes/mcp.ts). The provider plugin accepts varying native loopback ports. Here registration and exchange require the same exact callback, including port. Dynamic registration avoids fetching client-supplied metadata. HTTPS callbacks and loopback HTTP callbacks must be canonical, without queries or fragments. The browser brings an opaque cookie through sign-in and the consent form binds it to the account. Only a same-origin POST can answer.

Codes last two minutes, need S256 PKCE and work once. Both requests must name the exact MCP resource. Access lasts 15 minutes. A rotating refresh token expires after seven idle days. Reusing an old refresh token ends the grant. Signing out elsewhere, a new password or joining accounts revokes apps. Deleting the account cascades. Registrations without activity expire after 90 days. Network limits cover unsigned registration, and account limits cover granting access. Searches and writes count rows across apps. Undo has its own allowance.

See [the MCP authorization specification](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [the TypeScript SDK](https://ts.sdk.modelcontextprotocol.io/v2/serving/http) and [Better Auth's provider](https://better-auth.com/docs/plugins/oauth-provider). Run `npx vitest run test/mcp.test.ts` with the test database running.
