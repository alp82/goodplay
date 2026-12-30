import { refusal } from "../texts/list-refusal.ts";
import { read } from "./sync.ts";

export function unsaved(account: string) {
  const row = read(account).rows.find((r) => r.refused);
  if (!row?.refused) return null;
  return [row.book?.title, refusal.here, refusal[row.refused], refusal.leave].filter(Boolean).join(" · ");
}
