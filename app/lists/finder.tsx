import { useState, useEffect, useRef, useLayoutEffect, useId } from "react";
import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { noteNothing } from "../insight.ts";
import { useAnswer } from "../taste/ask";
import { labels as t } from "../texts/custom-lists";
import { audience as a } from "../texts/public-lists";
import type { StudioState } from "./studio";
import { Art } from "./art";
import "./finder.css";

export function Finder({ state }: { state: StudioState }) {
  const { input, add, games, full } = state;
  const [query, type] = useState(""),
    [term, ask] = useState(""),
    [page, turn] = useState(1);
  const panelId = useId();
  const [expanded, expand] = useState(false);
  const open = expanded && query.trim().length >= 2;
  const ready = open && term === query.trim();
  const answer = useAnswer("listGames", ready ? EMPTY_FORM : null, { text: term, page });
  const result = ready && !answer.waiting && !answer.failed ? answer.data : null;
  useEffect(() => {
    if (result) noteNothing("lists", term, result.total);
  }, [result, term]);
  const picked = new Set(games.map((g) => g.id));
  function search(value: string) {
    type(value);
    expand(true);
    turn(1);
  }
  function close() {
    search("");
    input.current?.focus({ preventScroll: true });
  }
  function choose(id: number) {
    if (!full && !picked.has(id)) {
      add(id);
      expand(false);
    }
  }
  useEffect(() => {
    const timer = setTimeout(() => ask(query.trim()), 135);
    return () => clearTimeout(timer);
  }, [query]);
  const { wrap, pop } = usePanel(open, input, type, turn);
  function step(to: number) {
    input.current?.focus({ preventScroll: true });
    turn(to);
  }
  return (
    <search ref={wrap} className="finder" aria-label={a.add}>
      <input
        ref={input}
        placeholder={t.search}
        aria-label={t.search}
        aria-controls={open ? panelId : undefined}
        type="search"
        autoComplete="off"
        maxLength={100}
        value={query}
        onClick={() => expand(true)}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (!open && e.key === "ArrowDown") expand(true);
          if (e.key === "Enter" && !e.nativeEvent.isComposing) {
            const game = result?.games.find((g) => !picked.has(g.id));
            if (game) choose(game.id);
          }
        }}
      />
      <div className="find-panel" popover="manual" ref={pop} id={panelId}>
        <div className="find-head">
          <output>
            {answer.failed
              ? t.error
              : !result
                ? t.loading
                : result.total
                  ? result.total + (result.more ? "+" : "") + " " + (result.total === 1 ? t.game : t.games)
                  : t.empty}
          </output>
          {answer.failed && <button onClick={answer.again}>{a.retry}</button>}
          {result && result.pages > 1 && (
            <>
              <button aria-label={t.previous} disabled={page === 1} onClick={() => step(page - 1)}>
                ‹
              </button>
              <small>
                {page} / {result.pages}
              </small>
              <button aria-label={t.forward} disabled={page === result.pages} onClick={() => step(page + 1)}>
                ›
              </button>
            </>
          )}
          <button aria-label={t.close} onClick={close}>
            ×
          </button>
        </div>
        <div className="hits" key={term + ":" + page}>
          {result?.games.map((g) => (
            <button
              key={g.id}
              aria-label={[g.name, g.releaseYear, picked.has(g.id) ? a.added : a.add].filter(Boolean).join(" · ")}
              disabled={full || picked.has(g.id)}
              onClick={() => choose(g.id)}
            >
              <Art g={g} />
              <span>
                {g.name}
                {g.releaseYear && <small> · {g.releaseYear}</small>}
              </span>
              <b>{picked.has(g.id) ? "✓" : "+"}</b>
            </button>
          ))}
        </div>
      </div>
    </search>
  );
}
function position(panel: HTMLElement, field: HTMLElement) {
  const r = field.getBoundingClientRect(),
    v = window.visualViewport;
  const start = v?.offsetTop ?? 0,
    end = start + (v?.height ?? innerHeight);
  const below = end - r.bottom,
    above = r.top - start;
  const up = below < 248 && above > below;
  Object.assign(panel.style, {
    width: r.width + "px",
    left: r.left + "px",
    maxHeight: Math.max(100, Math.min(460, (up ? above : below) - 18)) + "px",
    top: up ? "auto" : r.bottom + 6 + "px",
    bottom: up ? innerHeight - r.top + 6 + "px" : "auto",
  });
}

function usePanel(open: boolean, input: StudioState["input"], type: (q: string) => void, turn: (n: number) => void) {
  const wrap = useRef<HTMLElement>(null),
    pop = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!open) return;
    const box = pop.current!,
      field = input.current!;
    const viewport = window.visualViewport;
    let frame = 0;
    const place = (event: Event) => {
      if (event.target instanceof Node && box.contains(event.target)) return;
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => position(box, field));
    };
    const keyboard = (e: KeyboardEvent) => {
      if (e.isComposing) return;
      if (e.key === "Escape") {
        e.preventDefault();
        type("");
        turn(1);
        field.focus({ preventScroll: true });
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = Array.from(box.querySelectorAll<HTMLButtonElement>(".hits button:enabled"));
      const i = list.indexOf(e.target as HTMLButtonElement) + (e.key === "ArrowUp" ? -1 : 1);
      e.preventDefault();
      (list[i] ?? field).focus();
    };
    const outside = (e: Event) => {
      if (!wrap.current?.contains(e.target as Node)) {
        type("");
        turn(1);
      }
    };
    const area = wrap.current!;
    area.addEventListener("keydown", keyboard);
    box.showPopover();
    position(box, field);
    addEventListener("scroll", place, true);
    addEventListener("resize", place);
    viewport?.addEventListener("resize", place);
    viewport?.addEventListener("scroll", place);
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    return () => {
      area.removeEventListener("keydown", keyboard);
      cancelAnimationFrame(frame);
      box.hidePopover();
      removeEventListener("scroll", place, true);
      removeEventListener("resize", place);
      viewport?.removeEventListener("resize", place);
      viewport?.removeEventListener("scroll", place);
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
    };
  }, [open, input, type, turn]);
  return { wrap, pop };
}
