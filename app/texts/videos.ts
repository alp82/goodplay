import { both } from "../../core/language.ts";

export const kinds = both(
  { trailer: "Trailer", gameplay: "Gameplay", review: "Short · Review" },
  { trailer: "Trailer", gameplay: "Gameplay", review: "Short · Kritik" },
);
export const play = both("Play YouTube video", "YouTube-Video abspielen");
export const close = both("Close", "Schließen");
export const heading = both("YouTube videos", "YouTube-Videos");
export const provider = both((channel: string) => `YouTube · ${channel}`, (channel) => `YouTube · ${channel}`);
