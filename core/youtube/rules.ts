import { isFromCollector } from "../critics/index.ts";
import type { Language } from "../language.ts";
import type { Video } from "./client.ts";

export type Kind = "trailer" | "gameplay" | "review";
export interface Clip {
  id: string;
  kind: Kind;
  title: string;
  channel: string;
}

const unsafe =
  /spoiler|walk[ -]?through|playthrough|longplay|let.?s play|ending|final(?! fantasy)|boss|secret|twist|lösung|loesung|komplett|durchgespielt|geheimnis|sch(luss|urke)|verrat|enthüllt|\b(ende|tod|death|dies|part|teil|episode|chapter|kapitel|mission|story|dlc|mod|reaction|reacts|cutscene|guide|lore)\b/i;

export function kindOf(label: string): Exclude<Kind, "review"> | null {
  if (!clean(label)) return null;
  const trailer = /\btrailer\b/i.test(label);
  const gameplay = /\bgame[ -]?play\b/i.test(label);
  return trailer === gameplay ? null : trailer ? "trailer" : "gameplay";
}

function clean(text: string) {
  return !isFromCollector(text) && !unsafe.test(text);
}

export function visible(video: Video): video is Video & { snippet: { title: string; channelTitle: string } } {
  const { status, snippet, contentDetails: details } = video;
  const regions = details?.regionRestriction;
  return (
    status?.privacyStatus === "public" &&
    status.embeddable === true &&
    status.madeForKids === false &&
    !!details &&
    !details.contentRating?.ytRating &&
    !regions?.allowed &&
    !regions?.blocked?.length &&
    !!snippet?.title &&
    !!snippet.channelTitle &&
    snippet.liveBroadcastContent === "none" &&
    clean(snippet.title) &&
    clean(snippet.channelTitle)
  );
}

const words = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** Public metadata has no Shorts flag. Require both the creator’s tag and a
 * vertical player. Avoid guessing from duration, thumbnails or search rank. */
export function review(video: Video, game: string, language: Language): boolean {
  if (!visible(video)) return false;
  const { snippet, player } = video;
  const duration = /^PT(?:(\d+)M)?(?:(\d+)S)?$/.exec(video.contentDetails?.duration ?? "");
  const seconds = Number(duration?.[1] ?? 0) * 60 + Number(duration?.[2] ?? 0);
  if (!seconds || seconds > 60 || !(Number(player?.embedHeight) > Number(player?.embedWidth))) return false;
  if (!/#shorts\b/i.test(snippet.title) || !/\breview\b/i.test(snippet.title)) return false;
  if ((snippet.defaultAudioLanguage ?? snippet.defaultLanguage)?.split("-")[0] !== language) return false;
  const name = words(game);
  if (name.length < 4 || !/(game|gaming|games|spiel|zocken|nintendo|xbox|playstation|steam|ps[45])/i.test(snippet.title + " " + snippet.channelTitle))
    return false;
  const text = words(snippet.title.replace(/#[\p{L}\p{N}_]+/gu, " "));
  return [
    `${name} review`,
    `review ${name}`,
    `${name} game review`,
    `${name} kurz review`,
    `${name} short review`,
    `${name} review in 60 seconds`,
    `${name} review in 60 sekunden`,
    `60 second ${name} review`,
  ].includes(text);
}
