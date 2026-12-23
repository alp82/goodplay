import { SHELF } from "../components/account/shelf";
import { remember } from "../remember.server";
import { firstTable } from "../taste/first-table.server.ts";

const A_MINUTE = 60_000;

/** Games that most people know, for somebody who hasn't said anything about any yet. They only decorate, so nobody waits for them or is kept from signing in. */
export const coversFor = remember(async () => (await firstTable()).slice(0, SHELF).map(({ id, name, coverImageId }) => ({ id, name, coverImageId })), { instead: [], goodFor: () => A_MINUTE });
