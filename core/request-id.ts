import { AsyncLocalStorage } from "node:async_hooks";
import { randomBytes } from "node:crypto";
import { inCommon } from "./in-common.ts";

/** Holds the current HTTP request's ID across async server calls so logs, errors and error pages share it. */
const store = inCommon("request id", () => new AsyncLocalStorage<string>());

export const newRequestId = (): string => `req-${randomBytes(6).toString("hex")}`;

export const currentRequestId = (): string | undefined => store.getStore();

export const withRequestId = <T>(rid: string, run: () => T): T => store.run(rid, run);
