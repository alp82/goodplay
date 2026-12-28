import { type Among, amongParams, readAmong } from "../feel/among.ts";

/** Keep single-platform links. Each further platform is another way to play the same games. */
export type WallFilters = Among & { morePlatforms?: string[] };

export function chosenPlatforms({ platform, morePlatforms = [] }: WallFilters): string[] {
  return platform ? [platform, ...morePlatforms] : [];
}

export function withPlatforms(among: Among, [platform, ...morePlatforms]: string[]): WallFilters {
  return { ...among, platform: platform ?? null, morePlatforms };
}

export function readWallFilters(params: URLSearchParams): WallFilters {
  const values = params.getAll("platform").map((slug) => slug.replaceAll("\0", "")).filter(Boolean);
  return withPlatforms(readAmong(params), [...new Set(values)]);
}

export function wallParams(among: WallFilters) {
  const params = new URLSearchParams(amongParams(among));
  for (const slug of among.morePlatforms ?? []) params.append("platform", slug);
  return params;
}

export function setPlatforms(params: URLSearchParams, platforms: string[]) {
  params.delete("platform");
  for (const slug of platforms) params.append("platform", slug);
}

export function wallSearch(among: WallFilters): string {
  const params = wallParams(among);
  return params.size > 0 ? `?${params}` : "";
}
