import { useState } from "react";
import { labels as t } from "../texts/custom-lists";
import { make } from "./model";
import type { StudioState } from "./studio";
import { Art } from "./art";
export function Editor({ state }: { state: StudioState }) {
  const { book, change, own, want, open, books, input, query, search, hits, add, answer, term, games, variant } = state;
  const row = state.shelf.rows.find((r) => r.key === book.key);
  return (
    <aside aria-label={t.edit}>
      <input
        maxLength={100}
        className="title"
        aria-label={t.title}
        placeholder={t.title}
        value={book.title}
        onChange={(e) => change({ title: e.target.value })}
      />
      <div className="sources">
        <button disabled={!own.length} onClick={() => open(books.length, make(t.own, own))}>
          {t.own} · {own.length}
        </button>
        <button disabled={!want.length} onClick={() => open(books.length, make(t.want, want))}>
          {t.want} · {want.length}
        </button>
      </div>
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
            <button key={g.id} disabled={games.some((x) => x.id === g.id)} onClick={() => add(g.id)}>
              <Art g={g} />
              {g.name} · {g.releaseYear} <b>＋</b>
            </button>
          ))}
          {!hits.length && (answer.failed ? t.error : answer.waiting || term !== query.trim() ? t.loading : t.empty)}
        </div>
      )}
      {variant === 0 && (
        <div className="groups">
          {book.groups.map((g, i) => {
            function set(p: Partial<typeof g>) {
              change({ groups: book.groups.map((v, j) => (i === j ? { ...v, ...p } : v)) });
            }
            return (
              <div key={i}>
                <input type="color" aria-label={t.colour + " " + g.name} value={g.colour} onChange={(e) => set({ colour: e.target.value })} />
                <input maxLength={24} aria-label={t.group + " " + (i + 1)} value={g.name} onChange={(e) => set({ name: e.target.value })} />
              </div>
            );
          })}
        </div>
      )}
      {!row?.refused && <small>{!state.shelf.owner ? t.local : row?.pending ? t.waiting : t.saved}</small>}
      <Rows state={state} />
    </aside>
  );
}
function Rows({ state }: { state: StudioState }) {
  const { games, book, move, patch, count, remember, change } = state;
  const [over, hover] = useState(-1);
  const [offset, setOffset] = useState(0);
  const start = Math.min(offset, Math.max(0, Math.floor((count - 1) / 50) * 50));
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
      <ol className="rows" start={start + 1}>
        {games.slice(start, start + 50).map((g, j) => {
          const i = start + j;
          return (
            <li data-slot={i} key={g.id} className={over === i ? "target" : ""}>
              <button
                className="grip"
                aria-label={t.move + " " + g.name}
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId);
                  hover(i);
                }}
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-slot]");
                    if (el) hover(Number(el.dataset.slot));
                  }
                }}
                onPointerUp={() => {
                  if (over >= 0) move(i, over);
                  hover(-1);
                }}
                onPointerCancel={() => hover(-1)}
                onKeyDown={(e) => {
                  if (["ArrowUp", "ArrowDown"].includes(e.key)) {
                    e.preventDefault();
                    move(i, i + (e.key === "ArrowUp" ? -1 : 1));
                  }
                }}
              >
                ⠿
              </button>
              <Art g={g} />
              <div>
                <strong>{g.name}</strong>
                <input
                  aria-label={t.note + " " + g.name}
                  placeholder={t.note}
                  maxLength={180}
                  value={g.note}
                  onChange={(e) => patch(g.id, { note: e.target.value })}
                />
              </div>
              <select aria-label={t.group + " " + g.name} value={g.tier} onChange={(e) => patch(g.id, { tier: +e.target.value })}>
                <option value={-1}>{t.unsorted}</option>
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
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                onBlur={(e) => {
                  if (e.target.validity.valid && e.target.value) move(i, +e.target.value - 1);
                  e.target.value = String(i + 1);
                }}
              />
              <button
                aria-label={t.remove + " " + g.name}
                onClick={() => {
                  remember({ key: book.key, item: book.items[i]!, at: i });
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
