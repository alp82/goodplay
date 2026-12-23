import { SHELF } from "../components/account/shelf";
import { firstTable } from "../taste/first-table.server.ts";

/** Games that most people know, for somebody who hasn't said anything about any yet. They only decorate, so nobody is kept from signing in when there are none just now. */
export const coversFor = async () => (await firstTable().catch(() => [])).slice(0, SHELF).map(({ id, name, coverImageId }) => ({ id, name, coverImageId }));
