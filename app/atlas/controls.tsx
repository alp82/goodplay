import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { inDigits } from "../../core/language.ts";
import { LEVEL_WORDS } from "../taste/words.ts";
import { goesFor, putsOff } from "../texts/fits.ts";
import * as say from "../texts/atlas.ts";
import type { OwnMatch } from "../taste/answers.server.ts";
import type { Trait } from "../feel/atlas.server.ts";

export const css = (props: Record<string, string | number>) => props as CSSProperties;
export function Mark({ word, match }: { word: Trait; match: OwnMatch | null | undefined }) {
  const no = match?.off.includes(word.key),
    yes = match?.yours.includes(word.key);
  return no || yes ? (
    <span className="gp-mark" data-no={no || undefined}>
      <span aria-hidden="true">{no ? "×" : "♥"}</span>
      <span className="visually-hidden">{no ? putsOff : goesFor}</span>
    </span>
  ) : null;
}
export function Taste({ match, words, go }: { match: OwnMatch | null | undefined; words: Trait[]; go: (word: Trait) => void }) {
  const [shown, show] = useState(false);
  const pop = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!shown) return;
    const away = (e: Event) => {
      if (!pop.current?.contains(e.target as Node)) show(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        show(false);
        pop.current?.querySelector("button")?.focus();
      }
    };
    window.addEventListener("pointerdown", away);
    window.addEventListener("focusin", away);
    window.addEventListener("keydown", esc, true);
    return () => {
      window.removeEventListener("pointerdown", away);
      window.removeEventListener("focusin", away);
      window.removeEventListener("keydown", esc, true);
    };
  }, [shown]);
  if (!match?.level || match.missing || match.unknown) return null;
  const liked = words.filter((w) => match.yours.includes(w.key) && !match.off.includes(w.key));
  const avoid = words.filter((w) => match.off.includes(w.key));
  const title = LEVEL_WORDS[match.level];
  if (!liked.length && !avoid.length) return <span className="gp-taste">{title}</span>;
  return (
    <div ref={pop} className="gp-taste">
      <button aria-expanded={shown} onClick={() => show(!shown)}>
        ♥ {title} {shown ? "−" : "+"}
      </button>
      {shown && (
        <div>
          {[liked, avoid].map((set, i) =>
            set.length ? (
              <section key={i}>
                <b>{i ? say.avoid : say.liked}</b>
                {set.map((w) => (
                  <button
                    key={w.key}
                    onClick={() => {
                      show(false);
                      go(w);
                    }}
                  >
                    {w.text} ›
                  </button>
                ))}
              </section>
            ) : null,
          )}
        </div>
      )}
    </div>
  );
}

export function Note({ word, match, clear }: { word: Trait; match: OwnMatch | null | undefined; clear: () => void }) {
  const text = word.graded ? say.asStrong : say.present;
  const feeling = match?.off.includes(word.key) ? putsOff : match?.yours.includes(word.key) ? goesFor : "";
  return (
    <aside className="gp-note">
      <p id="atlas-detail" aria-live="polite" aria-atomic="true">
        <strong>{word.text}</strong>
        {word.graded && <b>{word.strong ? say.prominent : say.lighter}</b>}
        {feeling && <b className="gp-mark">{feeling}</b>}
        <span>{text(inDigits(word.count), inDigits(word.known))}</span>
      </p>
      <button onClick={clear} aria-label={say.closeDetail}>
        ×
      </button>
    </aside>
  );
}

// Let vertical reading stay native. Ignore incidental sideways movement.
export function useSwipe(turn: (delta: number) => void) {
  const start = useRef<{ x: number; y: number }>(null);
  const release = (e: PointerEvent<HTMLElement>) => {
    const from = start.current;
    start.current = null;
    e.currentTarget.style.removeProperty("--pull");
    if (!from || e.type !== "pointerup") return;
    const dx = e.clientX - from.x;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(e.clientY - from.y) * 1.5) turn(dx < 0 ? 1 : -1);
  };
  return {
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (!e.isPrimary || e.button !== 0) return;
      start.current = { x: e.clientX, y: e.clientY };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      if (!start.current) return;
      const dx = e.clientX - start.current.x;
      if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(e.clientY - start.current.y) * 1.5) {
        e.currentTarget.setPointerCapture(e.pointerId);
        e.currentTarget.style.setProperty("--pull", Math.max(-80, Math.min(80, dx * 0.32)) + "px");
      }
    },
    onPointerCancel: release,
    onPointerUp: release,
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      if (!e.currentTarget.hasPointerCapture(e.pointerId)) release(e);
    },
  };
}
