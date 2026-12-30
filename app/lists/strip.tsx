import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { labels as t } from "../texts/custom-lists";
import { Poster } from "./poster";
import { Art, type Props } from "./art";
import { still } from "./flight";

interface Preview {
  id: number;
  to: number;
}
interface StripProps extends Pick<Props, "games" | "picture" | "move"> {
  at: number;
  left: number | undefined;
  select: (to: number) => void;
  drag: Preview | null;
  preview: (value: Preview | null) => void;
}

// The last place is on the left. Measure slots, not the animated covers.
function useTrack(count: number, at: number, initial: number | undefined) {
  const track = useRef<HTMLDivElement>(null);
  const [width, resize] = useState(0);
  const [left, scroll] = useState(initial ?? 0);
  const restore = useRef(initial);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el) return;
    const measure = () => resize(el.clientWidth);
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    measure();
    return () => observer.disconnect();
  }, []);
  const slots = Math.max(1, Math.min(count, Math.floor(width / 52)));
  const stride = Math.min(88, Math.floor(width / slots));
  const inset = Math.max(0, (width - count * stride) / 2);
  useLayoutEffect(() => {
    const el = track.current;
    if (!el || !stride) return;
    if (restore.current !== undefined) {
      el.scrollLeft = restore.current;
      restore.current = undefined;
      return;
    }
    const x = (count - 1 - at) * stride;
    if (x < el.scrollLeft || x + stride > el.scrollLeft + width) {
      el.scrollTo({ left: Math.max(0, x - (width - stride) / 2), behavior: still() ? "instant" : "smooth" });
    }
  }, [at, count, stride, width]);
  const first = stride ? Math.max(0, Math.floor(left / stride) - 3) : 0;
  return { track, scroll, first, stride, inset, slots };
}
function useSlide({ move, select, preview, games }: StripProps, track: React.RefObject<HTMLDivElement | null>, stride: number, inset: number) {
  const [pointer, hold] = useState<{ id: number; pointer: number; origin: number; offset: number } | null>(null);
  const x = useRef(0);
  const last = games.length - 1;
  function down(e: PointerEvent<HTMLButtonElement>, id: number) {
    const el = track.current;
    if (!el || !move || !e.isPrimary || e.button !== 0) return;
    const box = e.currentTarget.getBoundingClientRect();
    el.setPointerCapture(e.pointerId);
    x.current = e.clientX;
    hold({ id, pointer: e.pointerId, origin: e.clientX, offset: e.clientX - box.left - box.width / 2 });
  }
  useLayoutEffect(() => {
    const el = track.current;
    if (!el || !pointer) return;
    const { id, offset } = pointer;
    let frame = 0,
      previous = -1;
    const origin = pointer.origin;
    function cancel() {
      hold(null);
      preview(null);
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") cancel();
    };
    const position = () => {
      const rect = el.getBoundingClientRect();
      const pixel = x.current - offset - rect.left + el.scrollLeft - inset;
      const slot = Math.max(0, Math.min(last, Math.floor(pixel / stride)));
      return { to: last - slot, pixel: Math.max(0, Math.min(last * stride, pixel - stride / 2)) };
    };
    const follow = () => {
      const rect = el.getBoundingClientRect();
      if (Math.abs(x.current - origin) > 5) {
        if (x.current < rect.left + 24) el.scrollLeft -= 9;
        if (x.current > rect.right - 24) el.scrollLeft += 9;
      }
      const { to, pixel } = position();
      if (to !== previous) {
        preview({ id, to });
        previous = to;
      }
      el.style.setProperty("--held", inset + pixel + 4 + "px");
      frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener("keydown", escape);
    const followPointer = (e: globalThis.PointerEvent) => {
      if (pointer.pointer === e.pointerId) x.current = e.clientX;
    };
    const release = (e: globalThis.PointerEvent) => {
      if (pointer.pointer !== e.pointerId) return;
      x.current = e.clientX;
      const { to } = position();
      cancel();
      move?.(id, to, true);
      select(to);
    };
    const lost = (e: globalThis.PointerEvent) => {
      if (e.target === el) cancel();
    };
    el.addEventListener("pointermove", followPointer);
    el.addEventListener("pointerup", release);
    el.addEventListener("pointercancel", cancel);
    el.addEventListener("lostpointercapture", lost);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", escape);
      el.removeEventListener("pointermove", followPointer);
      el.removeEventListener("pointerup", release);
      el.removeEventListener("pointercancel", cancel);
      el.removeEventListener("lostpointercapture", lost);
    };
  }, [track, pointer, stride, inset, last, move, select, preview]);
  return down;
}
export function Strip(props: StripProps) {
  const { games, at, move, select, drag, picture } = props;
  const last = games.length - 1;
  const { track, scroll, first, stride, inset, slots } = useTrack(games.length, at, props.left);
  const down = useSlide(props, track, stride, inset);
  const order = drag ? games.slice() : games;
  if (drag) {
    const from = order.findIndex((g) => g.id === drag.id);
    if (from >= 0) order.splice(drag.to, 0, order.splice(from, 1)[0]!);
  }
  const visible = Array.from({ length: Math.min(slots + 6, games.length - first) }, (_, i) => last - first - i);
  if (drag && !visible.includes(drag.to)) visible.push(drag.to);
  return (
    <>
      <div className="ranks" ref={track} data-sortable={!!move || undefined} onScroll={(e) => scroll(e.currentTarget.scrollLeft)}>
        <div style={{ width: stride * games.length, height: Math.max(60, ((stride - 8) * 4) / 3) + 36 }}>
          {visible.map((index) => {
            const game = order[index]!;
            const held = drag?.id === game.id;
            const label = t.place + " " + (index + 1) + " · " + game.name;
            const style = { left: held ? "var(--held)" : inset + (last - index) * stride + 4, width: Math.max(0, stride - 8) };
            if (!move)
              return (
                <div className="place-slot" key={game.id} style={style}>
                  <Poster game={game} list="strip" position={{ at }} aria-label={label} />
                  <button aria-pressed={index === at} aria-label={label} onClick={() => select(index)}>
                    #{index + 1}
                  </button>
                </div>
              );
            return (
              <button
                key={game.id}
                disabled={picture}
                aria-label={label}
                aria-pressed={index === (drag?.to ?? at)}
                data-held={held || undefined}
                style={style}
                onPointerDown={(e) => down(e, game.id)}
                onClick={() => select(index)}
                onKeyDown={(e) => {
                  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
                  e.preventDefault();
                  const to = index + (e.key === "ArrowLeft" ? 1 : -1);
                  if (to < 0 || to > last) return;
                  if (e.shiftKey && move) move(game.id, to, true);
                  select(to);
                  if (!e.shiftKey || !move) track.current?.querySelectorAll("button")[last - first - to]?.focus({ preventScroll: true });
                }}
              >
                <Art g={game} />
                <span>#{index + 1}</span>
              </button>
            );
          })}
        </div>
      </div>
      {!picture && games.length > slots && (
        <input
          type="range"
          min={0}
          max={last}
          value={last - (drag?.to ?? at)}
          aria-label={t.position}
          aria-valuetext={"#" + ((drag?.to ?? at) + 1)}
          onChange={(e) => select(last - Number(e.target.value))}
        />
      )}
    </>
  );
}
