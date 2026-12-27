import type { FilterOption } from "../../core/catalog/overview.ts";
import * as say from "../texts/line.ts";

/** "1998", "1990 to 1999", "Since 1998" or "Until 1998", and null when any year will do. */
export function yearsText(from: number | null, to: number | null): string | null {
  if (from === null) return to === null ? null : say.until(to);
  if (to === null) return say.since(from);
  return from === to ? `${from}` : say.fromTo(from, to);
}

/** What a choice is called. An old or mistyped link can name one that the list doesn't have. */
export const nameOf = (list: FilterOption[], slug: string | null): string => list.find((option) => option.slug === slug)?.name ?? slug ?? "";
