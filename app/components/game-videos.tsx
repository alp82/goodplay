import { useRef, useState } from "react";
import type { Clip } from "../../core/youtube/index.ts";
import * as say from "../texts/videos.ts";
import { noteEvent } from "../insight.ts";
import { addressOf } from "./arriving.ts";
import styles from "./game-videos.css?inline";

export default function GameVideos({ clips, art, cover }: { clips: Clip[]; art: string | undefined; cover: string | null }) {
  const [playing, setPlaying] = useState<Clip | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  if (!clips.length) return null;
  return (
    <section className="videos" aria-labelledby="videos-heading" data-later="">
      <style>{styles}</style>
      <h2 id="videos-heading">{say.heading}</h2>
      <div className="videos-film">
        {clips.map((clip) => {
          const { id, kind, title, channel } = clip;
          const picture = cover && (kind === "gameplay" || !art) ? addressOf(cover, "cover_big") : art && addressOf(art, "720p");
          return (
            <button
              key={id}
              data-short={kind === "review" || undefined}
              aria-label={[say.play, say.kinds[kind], title, channel].join(", ")}
              onClick={() => {
                noteEvent("video_played", { kind });
                setPlaying(clip);
                dialog.current?.showModal();
              }}
            >
              <span className="videos-art">
                {picture && <img loading="lazy" decoding="async" fetchPriority="low" src={picture} alt="" onError={(e) => (e.currentTarget.hidden = true)} />}
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path fill="currentColor" d="M7 4L21 12L7 20Z" />
                </svg>
              </span>
              <strong>{say.kinds[kind]}</strong>
              <small>{say.provider(channel)}</small>
            </button>
          );
        })}
      </div>
      <dialog ref={dialog} aria-labelledby="video-title" data-short={playing?.kind === "review" || undefined} onClose={() => setPlaying(null)}>
        <header>
          <strong id="video-title">{playing?.title}</strong>
          <button onClick={() => dialog.current?.close()}>{say.close} ×</button>
        </header>
        {/* YouTube is cross-origin and needs access to its own storage. */}
        {playing && (
          // oxlint-disable-next-line react/iframe-missing-sandbox
          <iframe sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
            title={playing.title}
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
            src={`https://www.youtube-nocookie.com/embed/${playing.id}`}
          />
        )}
      </dialog>
    </section>
  );
}
