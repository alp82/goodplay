import { Poster } from "./poster";
import { Strip } from "./strip";
import { useRef, useState, type PointerEvent } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";

export function TopList({ games, picture, selected, dragging, move, editing, spot }: Props) {
  const last = games.length - 1;
  const [current, set] = useState(() => Math.min(last, selected ?? spot?.at ?? last));
  const [drag, preview] = useState<{ id: number; to: number } | null>(null);
  const at = Math.min(last, drag?.to ?? dragging ?? current);
  function step(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft") set(Math.min(last, at + 1));
    if (e.key === "ArrowRight") set(Math.max(0, at - 1));
  }
  const g = (drag && games.find((v) => v.id === drag.id)) || games[at]!;
  const advance = () => set(at ? at - 1 : last);

  const canEdit = editing && !picture;
  const { down, swiped } = useSwipe(at, last, advance, set);
  return (
    <div className="premiere" data-first={!at || undefined}>
      <div className="stage">
        <b aria-live="polite" key={drag || dragging !== undefined ? "moving" : at} data-digits={String(at + 1).length}>
          {at + 1}
        </b>
        <div className="reveal-cover">
          {at > 0 && <span aria-hidden="true">#{at}</span>}
          {!canEdit ? (
            <Poster
              game={g}
              position={{ at }}
              className="jacket tear"
              onPointerDown={down}
              onKeyDown={step}
              onClick={(event) => {
                if (event.detail && swiped.current) event.preventDefault();
              }}
            >
              <span key={g.id}>
                <Art g={g} large />
              </span>
            </Poster>
          ) : (
            <button
              className="jacket tear"
              disabled={!last}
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
          )}
        </div>
        <div>
          <Caption g={g} />
          {!picture && last > 0 && (
            <button onKeyDown={step} className="primary" onClick={advance}>
              {at ? t.forward + " #" + at : t.again} <span>›</span>
            </button>
          )}
        </div>
      </div>
      {last > 0 && (
        <Strip
          games={games}
          picture={picture}
          left={spot?.left}
          {...(move && canEdit ? { move } : {})}
          at={dragging ?? current}
          select={set}
          drag={drag}
          preview={preview}
        />
      )}
    </div>
  );
}

function useSwipe(at: number, last: number, advance: () => void, set: (to: number) => void) {
  const swiped = useRef(false);
  function down(e: PointerEvent<HTMLElement>) {
    if (!e.isPrimary || e.button !== 0) return;
    swiped.current = false;
    const card = e.currentTarget,
      x = e.clientX;
    card.setPointerCapture(e.pointerId);
    card.onpointermove = (event) => {
      const dx = event.clientX - x;
      if (Math.abs(dx) > 5) swiped.current = true;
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
  return { down, swiped };
}
