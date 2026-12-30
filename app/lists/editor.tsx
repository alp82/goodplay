import { identified } from "../../core/lists.ts";
import { Tiers } from "./tiers";
import { useState, useEffect, useRef, useLayoutEffect } from "react";
import { labels as t } from "../texts/custom-lists";
import { make } from "./model";
import type { StudioState } from "./studio";
import { settle, still } from "./flight";
import { Art } from "./art";
export function Editor({ state }: { state: StudioState }) {
  const { book, change, own, want, open, books, input, query, search, hits, add, answer, term, games, variant } = state;
  const row = state.shelf.rows.find((r) => r.key === book.key);
  return (
    <aside hidden={state.picture} aria-label={t.edit}>
      <input
        maxLength={100}
        className="title"
        aria-label={t.title}
        placeholder={t.title}
        value={book.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      {!games.length && (own.length > 0 || want.length > 0) && (
        <div className="sources">
          <button disabled={!own.length} onClick={() => open(books.length, make(t.own, own))}>
            {t.own} · {own.length}
          </button>
          <button disabled={!want.length} onClick={() => open(books.length, make(t.want, want))}>
            {t.want} · {want.length}
          </button>
        </div>
      )}
      <input
        ref={input}
        placeholder={t.search}
        aria-label={t.search}
        type="search"
        maxLength={100}
        value={query}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Escape") search("");
          if (e.key === "Enter" && hits.length) add(hits[0]!.id);
        }}
      />
      {query.trim().length >= 2 && (
        <div className="hits">
          {hits.map((g) => (
            <button key={g.id} disabled={state.full || games.some((x) => x.id === g.id)} onClick={() => add(g.id)}>
              <Art g={g} />
              {g.name} · {g.releaseYear} <b>+</b>
            </button>
          ))}
          {!hits.length && (answer.failed ? t.error : answer.waiting || term !== query.trim() ? t.loading : t.empty)}
        </div>
      )}
      {variant === 0 && <Tiers state={state} />}
      <div className="status">
        <strong>
          {games.length} {games.length === 1 ? t.game : t.games}
        </strong>
        {!row?.refused && <small>{!state.shelf.owner ? t.local : row?.pending ? t.waiting : t.saved}</small>}
      </div>
      <Rows state={state} />
    </aside>
  );
}
// Position is calculated from the slots, independent of the animated rows.
function slot(list: HTMLOListElement, y: number) {
  const box = list.getBoundingClientRect();
  const n = list.children.length;
  return list.start - 1 + Math.max(0, Math.min(n - 1, Math.floor(((y - box.top) * n) / box.height)));
}
function useRows(order: string) {
  const rows = useRef<HTMLOListElement>(null);
  const previous = useRef(new Map<Element, number>());
  useLayoutEffect(() => {
    const list = rows.current;
    if (!order || !list || still()) return;
    const offsets = new Map<Element, number>();
    for (const row of list.querySelectorAll("li")) {
      const y = row.offsetTop;
      offsets.set(row, y);
      const old = previous.current.get(row);
      if (old !== undefined && old !== y && !row.classList.contains("target")) {
        row.animate([{ translate: "0 " + (old - y) + "px" }, { translate: "0 0" }], { duration: 190, easing: settle });
      }
    }
    previous.current = offsets;
  }, [order]);
  return rows;
}
function useDrag(state: StudioState, start: number) {
  const { book } = state;
  const { drag, preview } = state;
  const rows = useRows(
    state.games
      .slice(start, start + 50)
      .map((g) => g.id)
      .join(),
  );
  const pointer = useRef({ id: 0, y: 0, anchor: 0 });
  const dragging = drag?.key === book.key;
  useEffect(() => {
    if (!dragging) return;
    const list = rows.current,
      panel = list?.closest("aside");
    if (!list || !panel) return;
    function cancel(e: KeyboardEvent) {
      if (e.key === "Escape") preview(null);
    }
    let frame = 0;
    const follow = () => {
      const y = pointer.current.y;
      const bounds = panel.getBoundingClientRect();
      if (y < bounds.top + 28) panel.scrollTop -= 8;
      if (y > bounds.bottom - 28) panel.scrollTop += 8;
      const to = slot(list, y);
      const target = list.querySelector<HTMLElement>(".target");
      if (target) {
        const offset = y - pointer.current.anchor - list.getBoundingClientRect().top - target.offsetTop;
        target.style.translate = "0 " + Math.round(offset) + "px";
      }
      preview((old) => (old && old.to !== to ? { ...old, to } : old));
      frame = requestAnimationFrame(follow);
    };
    follow();
    window.addEventListener("keydown", cancel);
    return () => {
      cancelAnimationFrame(frame);
      for (const row of list.querySelectorAll("li")) row.style.translate = "";
      window.removeEventListener("keydown", cancel);
    };
  }, [dragging, preview, rows]);
  useEffect(() => () => preview(null), [preview]);
  function begin(e: React.PointerEvent, id: number, to: number) {
    const row = e.currentTarget.closest("li");
    if (!e.isPrimary || e.button !== 0 || !rows.current || !row) return;
    rows.current.setPointerCapture(e.pointerId);
    pointer.current = { id: e.pointerId, y: e.clientY, anchor: e.clientY - row.getBoundingClientRect().top };
    preview({ key: book.key, id, to });
  }
  const handlers: React.HTMLAttributes<HTMLOListElement> = {
    onPointerMove(e) {
      if (pointer.current.id === e.pointerId) pointer.current.y = e.clientY;
    },
    onPointerUp(e) {
      if (!drag || !dragging || pointer.current.id !== e.pointerId) return;
      preview(null);
      state.move(drag.id, slot(e.currentTarget, e.clientY));
    },
    onLostPointerCapture(e) {
      if (e.target === rows.current) preview(null);
    },
    onPointerCancel() {
      preview(null);
    },
  };
  return { active: dragging ? drag.id : null, rows, begin, handlers };
}
function Rows({ state }: { state: StudioState }) {
  const { games, book, move, patch, count, remember, change } = state;
  const [offset, setOffset] = useState(0);
  const start = Math.min(offset, Math.max(0, Math.floor((count - 1) / 50) * 50));
  const { active, rows, begin, handlers } = useDrag(state, start);
  return (
    <>
      {count > 50 && (
        <div className="steps">
          <button disabled={!start} onClick={() => setOffset(start - 50)}>
            {t.previous}
          </button>
          {start + 1}–{Math.min(count, start + 50)} / {count}
          <button disabled={start + 50 >= count} onClick={() => setOffset(start + 50)}>
            {t.forward}
          </button>
        </div>
      )}
      {count > 0 && (
        <div className="columns">
          <span>{t.group}</span>
          <span>{t.place}</span>
        </div>
      )}
      <ol ref={rows} className="rows" start={start + 1} {...handlers}>
        {games.slice(start, start + 50).map((g, j) => {
          const i = start + j;
          return (
            <li data-slot={i} key={g.id} className={active === g.id ? "target" : ""}>
              <button
                className="grip"
                aria-label={t.move + " " + g.name}
                onPointerDown={(e) => begin(e, g.id, i)}
                onKeyDown={(e) => {
                  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    move(g.id, i + (e.key === "ArrowUp" ? -1 : 1));
                  }
                }}
              />
              <Art g={g} />
              <div>
                <strong title={g.name}>{g.name}</strong>
                <input
                  aria-label={t.note + " " + g.name}
                  placeholder={t.note}
                  maxLength={180}
                  value={g.note}
                  onChange={(e) => patch(g.id, { note: e.target.value })}
                />
              </div>
              <select
                title={book.groups[g.tier]?.name ?? t.unsorted}
                style={{ color: book.groups[g.tier]?.colour }}
                aria-label={t.group + " " + g.name}
                value={g.tier}
                onChange={(e) => patch(g.id, { tier: +e.target.value })}
              >
                <option value={-1}>– {t.unsorted}</option>
                {book.groups.map((v, index) => (
                  <option key={index} value={index}>
                    {v.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                key={i}
                aria-label={t.position + " " + g.name}
                min="1"
                max={count}
                defaultValue={i + 1}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (+e.currentTarget.value === i + 1) move(g.id, i, true);
                    e.currentTarget.blur();
                  }
                }}
                onBlur={(e) => {
                  if (e.target.validity.valid && e.target.value && +e.target.value !== i + 1) {
                    const to = +e.target.value - 1;
                    move(g.id, to, true);
                    setOffset(Math.floor(to / 50) * 50);
                  }
                  e.target.value = String(i + 1);
                }}
              />
              <button
                aria-label={t.remove + " " + g.name}
                onClick={() => {
                  remember({ key: book.key, item: book.items[i]!, groupId: book.groups.map(identified)[g.tier]?.id, at: i });
                  change({ items: book.items.filter((x) => x.id !== g.id) });
                }}
              >
                ×
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
