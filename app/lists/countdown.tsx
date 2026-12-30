import { useState, type PointerEvent } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";

export function Countdown({ games, picture }: Props) {
  const [at, set] = useState(games.length - 1);
  const g = games[at]!;
  const advance = () => set(at ? at - 1 : games.length - 1);
  const start = Math.max(0, Math.min(at - 2, games.length - 8));
  function down(e: PointerEvent<HTMLButtonElement>) {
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
      if (event.type === "pointerup" && Math.abs(event.clientX - x) > 45) {
        card.onclick = (ev) => ev.stopPropagation();
        if (event.clientX > x && at < games.length - 1) set(at + 1);
        else advance();
      }
    };
  }
  return (
    <div className="premiere">
      <div className="stage">
        <b key={"n" + at} data-digits={String(at + 1).length}>
          {at + 1}
        </b>
        <button className="jacket tear" key={g.id} onPointerDown={down} onClick={advance}>
          <Art g={g} />
        </button>
        <div>
          <Caption g={g} />
          {!picture && (
            <button className="primary" onClick={advance}>
              {at ? t.next + " #" + at : t.again} <span>›</span>
            </button>
          )}
        </div>
      </div>
      <div className="ranks">
        {games.slice(start, start + 8).map((v, i) => (
          <button key={v.id} aria-pressed={start + i === at} onClick={() => set(start + i)}>
            {start + i < at ? "#" + (start + i + 1) : <Art g={v} />}
          </button>
        ))}
      </div>
      {!picture && games.length > 8 && (
        <input type="range" min={1} max={games.length} value={at + 1} aria-label={t.position} onChange={(e) => set(+e.target.value - 1)} />
      )}
    </div>
  );
}

