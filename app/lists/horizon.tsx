import { Poster } from "./poster";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";
import { still } from "./flight";
const wrap = (n: number, size: number) => ((n % size) + size) % size;

// Fractional slots, including the turns before and after the current lap.
// Release projects the last few samples onto a detent. A new press stops the flight immediately.
function useDial(size: number, initial: number) {
  const [phase, paint] = useState(initial);
  const position = useRef(initial),
    frame = useRef(0),
    drag = useRef(false);
  useEffect(() => () => cancelAnimationFrame(frame.current), []);
  function move(value: number) {
    position.current = value;
    paint(value);
  }
  function glide(to: number, speed = 0) {
    cancelAnimationFrame(frame.current);
    const from = position.current,
      distance = to - from;
    // Cross very long lists at the fastest point without flashing a hundred covers.
    const travel = Math.sign(distance) * Math.min(Math.abs(distance), 18);
    if (still() || size === 1 || Math.abs(distance) < 0.001) {
      move(to);
      return;
    }
    const duration = Math.min(1900, 340 + Math.abs(distance) * 95);
    const slope = speed * distance > 0 ? Math.min(3, Math.max(1.5, (speed * duration) / distance)) : 0;
    const start = performance.now();
    function tick(now: number) {
      const p = Math.min(1, Math.max(0, (now - start) / duration));
      const progress = p * p * (3 - 2 * p) + slope * p * (1 - p) * (1 - p);
      move(from + travel * progress + (progress < 0.5 ? 0 : distance - travel));
      if (p < 1) frame.current = requestAnimationFrame(tick);
    }
    frame.current = requestAnimationFrame(tick);
  }
  function down(e: PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !e.isPrimary || size === 1) return;
    cancelAnimationFrame(frame.current);
    const box = e.currentTarget,
      from = position.current,
      start = e.clientX;
    const step = Math.max(50, box.clientWidth * 0.155);
    let previous = start,
      time = e.timeStamp,
      v = 0;
    drag.current = false;
    box.onpointermove = (event) => {
      if (Math.abs(start - event.clientX) < 5 && !drag.current) return;
      if (!drag.current) box.setPointerCapture(event.pointerId);
      drag.current = true;
      v = 0.5 * v + (0.5 * (previous - event.clientX)) / step / Math.max(8, event.timeStamp - time);
      time = event.timeStamp;
      previous = event.clientX;
      move(from + (start - previous) / step);
    };
    function release(event: globalThis.PointerEvent) {
      box.onpointermove = null;
      box.onpointerup = null;
      box.onpointercancel = null;
      if (event.timeStamp - time > 90 || event.type === "pointercancel") v = 0;
      glide(Math.round(position.current + Math.max(-8, Math.min(8, v * 170))), v);
    }
    box.onpointerup = release;
    box.onpointercancel = release;
  }
  return { phase, down, glide, drag };
}

function layout(distance: number) {
  const d = Math.abs(distance);
  const x = Math.sign(distance) * (17 * Math.min(1, d) + 10 * d);
  const y = 9 - 5 * d;
  return {
    transform:
      "translate(-50%,-50%) translate(" +
      x +
      "cqw," +
      y +
      "cqh) perspective(760px) rotateY(" +
      -Math.sign(distance) * Math.min(d * 44, 61) +
      "deg) scale(" +
      Math.max(0.5, 1 - 0.16 * d) +
      ")",
    zIndex: Math.round(100 - 10 * d),
    opacity: Math.min(1, Math.max(0, 4 - d)),
  };
}
export function Horizon({ games, picture, editing, spot }: Props) {
  const n = games.length,
    { phase, down, glide, drag } = useDial(n, spot?.at ?? 0);
  const centre = Math.round(phase),
    at = wrap(centre, n);
  const slots = Math.min(n, 7);
  const start = centre - Math.floor(slots / 2);
  const game = games[at]!;
  function spin() {
    if (n < 2) return;
    const skip = 1 + Math.floor(Math.random() * (n - 1));
    glide(centre + skip + (n < 10 ? n : 0));
  }
  return (
    <div className="dial">
      <div
        className="sky"
        onPointerDown={down}
        onClickCapture={(e) => {
          if (drag.current && e.detail) {
            e.preventDefault();
            e.stopPropagation();
          }
        }}
      >
        {Array.from({ length: slots }, (_, i) => {
          const step = start + i,
            g = games[wrap(step, n)]!;
          if (!editing || picture)
            return (
              <Poster
                key={g.id}
                game={g}
                position={{ at }}
                className="jacket satellite"
                style={layout(step - phase)}
                aria-current={step === centre || undefined}
              />
            );
          return (
            <button
              key={g.id}
              style={layout(step - phase)}
              className="jacket satellite"
              aria-pressed={step === centre}
              onClick={() => (step === centre ? spin() : glide(step))}
            >
              <Art g={g} />
            </button>
          );
        })}
      </div>
      <Caption g={game} />
      {!picture && n > 1 && (
        <div className="steps">
          <button onClick={() => glide(centre - 1)} aria-label={t.previous}>
            ‹
          </button>
          <button className="primary" onClick={spin}>
            {t.spin}
          </button>
          <button onClick={() => glide(centre + 1)} aria-label={t.forward}>
            ›
          </button>
        </div>
      )}
    </div>
  );
}
