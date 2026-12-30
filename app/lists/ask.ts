import { ROOT } from "../../core/language.ts";
import { catalog } from "../taste/catalog.ts";

export function post(body: unknown, path: "/report-list" | "/account/collections" = "/account/collections") {
  return fetch(ROOT + path, {
    method: "POST",
    headers: { "content-type": "application/json", "x-goodplay-catalog": catalog },
    cache: "no-store",
    body: JSON.stringify(body),
  });
}
