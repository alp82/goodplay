import type { Verdict } from "./data.ts";

export function playableFirst(ids: number[], hint: (id: number) => Verdict) {
  const groups = Map.groupBy(ids, hint);
  return (["well", "enough", null, "short"] as const).flatMap((key) => groups.get(key) ?? []);
}
