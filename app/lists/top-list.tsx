import { useRef, useState, type PointerEvent } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";

export function TopList({ games, picture, revealPosition }: Props) {
  const last = games.length - 1;
  const [at, set] = useState(Math.min(last, revealPosition ?? last));
  function step(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft") set(Math.min(last, at + 1));
    if (e.key === "ArrowRight") set(Math.max(0, at - 1));
  }
  const g = games[at]!;
  const advance = () => set(at ? at - 1 : last);
  const start = Math.max(0, Math.min(last - at - 3, games.length - 8));
  const swiped = useRef(false);
  function down(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    swiped.current = false;
    const card = e.currentTarget,
      x = e.clientX;
    card.setPointerCapture(e.pointerId);
    card.onpointermove = (event) => {
      const dx = event.clientX - x;
      card.style.translate = dx + "px 0";
      card.style.rotate = dx * 0.055 + "deg";
    };
    card.onpointercancel = card.onpointerup = (event) => {
      card.onpointermove = null;
      card.style.translate = "";
      card.style.rotate = "";
      if (event.type === "pointerup" && Math.abs(event.clientX - x) > 40) {
        swiped.current = true;
        if (event.clientX > x) set(Math.min(last, at + 1));
        else advance();
      }
    };
  }
  return (
    <div className="premiere" data-first={!at || undefined}>
      <div className="stage">
        <b key={at} data-digits={String(at + 1).length}>
          {at + 1}
        </b>
        <div className="reveal-cover">
          {at > 0 && <span aria-hidden="true">#{at}</span>}
          <button
            className="jacket tear"
            disabled={picture || !last}
            onKeyDown={step}
            onPointerDown={down}
            onClick={(e) => {
              if (!e.detail || !swiped.current) advance();
            }}
          >
            <span key={g.id}>
              <Art g={g} large />
            </span>
          </button>
        </div>
        <div>
          <Caption g={g} />
          {!picture && last > 0 && (
            <button onKeyDown={step} className="primary" onClick={advance}>
              {at ? t.next + " #" + at : t.again} <span>›</span>
            </button>
          )}
        </div>
      </div>
      {last > 0 && (
        <div className="ranks">
          {Array.from({ length: Math.min(games.length, 8) }, (_, i) => {
            const index = last - start - i,
              game = games[index]!;
            return (
              <button
                onKeyDown={step}
                key={game.id}
                disabled={picture}
                aria-label={t.place + " " + (index + 1)}
                aria-pressed={index === at}
                onClick={() => set(index)}
              >
                {index >= at && <Art g={game} />}
                <span>#{index + 1}</span>
              </button>
            );
          })}
        </div>
      )}
      {!picture && last >= 8 && (
        <input
          type="range"
          min={0}
          max={last}
          value={last - at}
          aria-label={t.position}
          aria-valuetext={"#" + (at + 1)}
          onChange={(e) => set(last - Number(e.target.value))}
        />
      )}
    </div>
  );
}
