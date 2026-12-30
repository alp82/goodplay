import { RateLimiter, systemClock } from "../limiter.ts";
import type { Language } from "../language.ts";

export interface Video {
  id: string;
  status?: { privacyStatus?: string; embeddable?: boolean; madeForKids?: boolean };
  snippet?: {
    title?: string;
    channelTitle?: string;
    defaultAudioLanguage?: string;
    defaultLanguage?: string;
    liveBroadcastContent?: string;
  };
  contentDetails?: { duration?: string; contentRating?: { ytRating?: string }; regionRestriction?: { allowed?: string[]; blocked?: string[] } };
  player?: { embedWidth?: string; embedHeight?: string };
}

export function youtube(key: string) {
  const pace = new RateLimiter({ perSecond: 4, maxOpen: 1, clock: systemClock });
  async function get<T>(method: string, params: Record<string, string>): Promise<T[]> {
    const response = await pace.run(() =>
      fetch(`https://www.googleapis.com/youtube/v3/${method}?${new URLSearchParams(params)}`, {
        headers: { "X-Goog-Api-Key": key, "User-Agent": "GoodPlay/1.0 (https://goodplay.gg)" },
        signal: AbortSignal.timeout(15000),
      }),
    );
    if (!response.ok) throw new Error(`YouTube ${method} returned ${response.status}`);
    const data = (await response.json()) as { items?: T[] };
    if (!Array.isArray(data.items)) throw new Error("Missing YouTube items");
    return data.items;
  }
  return {
    videos: (ids: string[]) =>
      get<Video>("videos", {
        part: "snippet,status,contentDetails,player",
        maxWidth: "640",
        id: ids.join(","),
        fields:
          "items(id,status(privacyStatus,embeddable,madeForKids),snippet(title,channelTitle,defaultAudioLanguage,defaultLanguage,liveBroadcastContent),contentDetails(duration,contentRating/ytRating,regionRestriction),player(embedWidth,embedHeight))",
      }),
    async search(name: string, language: Language) {
      const hits = await get<{ id: { videoId: string } }>("search", {
        part: "snippet",
        type: "video",
        fields: "items(id/videoId)",
        maxResults: "25",
        videoEmbeddable: "true",
        videoSyndicated: "true",
        videoDuration: "short",
        safeSearch: "strict",
        relevanceLanguage: language,
        regionCode: language === "de" ? "DE" : "US",
        q: `${name} game review #shorts -ending -spoiler -walkthrough -boss -ende`,
      });
      return hits.map((hit) => hit.id.videoId).filter((id) => /^[\w-]{11}$/.test(id));
    },
  };
}
