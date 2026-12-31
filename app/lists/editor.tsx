import { identified } from "../../core/lists.ts";
import { filtered } from "../../core/lists.ts";
import { Audience } from "./audience";
import { audience as a } from "../texts/public-lists";
import { Tiers } from "./tiers";
import { useState } from "react";
import { labels as t } from "../texts/custom-lists";
import { make } from "./model";
import type { StudioState } from "./studio";
import { useDrag } from "./reorder";
import { Art } from "./art";
export default function Editor({ state }: { state: StudioState }) {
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
      <Visibility state={state} />
      {!games.length && (own.length > 0 || want.length > 0) && (
        <div className="sources">
          <button disabled={!own.length} onClick={() => open(books.length, { ...make(t.own, own), audience: book.audience ?? "private" })}>
            {t.own} · {own.length}
          </button>
          <button disabled={!want.length} onClick={() => open(books.length, { ...make(t.want, want), audience: book.audience ?? "private" })}>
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
      {!!games.length && (book.audience === "public" || row?.link) && (
        <small className="notice" id="visible-notes">
          {a.note}
        </small>
      )}
      <Rows state={state} />
    </aside>
  );
}
function Rows({ state }: { state: StudioState }) {
  const { games, book, move, patch, count, remember, change } = state;
  const [offset, setOffset] = useState(0);
  const start = Math.min(offset, Math.max(0, Math.floor((count - 1) / 50) * 50));
  const chunk = games.slice(start, start + 50);
  const { active, rows, begin, handlers } = useDrag({
    key: book.key,
    order: chunk.map((g) => g.id).join(),
    drag: state.drag,
    preview: state.preview,
    move,
    paginate: setOffset,
    count,
  });
  return (
    <>
      {count > 50 && (
        <div className="steps">
          <button disabled={!start} onClick={() => setOffset(Math.max(0, start - 50))}>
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
        </div>
      )}
      <ol ref={rows} className="rows" start={start + 1} {...handlers}>
        {chunk.map((g, j) => {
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
                    const to = i + (e.key === "ArrowUp" ? -1 : 1);
                    if (to < 0 || to >= count) return;
                    move(g.id, to);
                    if (to < start || to >= start + 50) {
                      setOffset(Math.floor(to / 50) * 50);
                      requestAnimationFrame(() => rows.current?.querySelector<HTMLButtonElement>('[data-slot="' + to + '"] .grip')?.focus());
                    }
                  }
                }}
              />
              <Art g={g} />
              <div>
                <strong title={g.name}>{g.name}</strong>
                <input
                  aria-label={t.note + " " + g.name}
                  aria-describedby={book.audience === "public" ? "visible-notes" : undefined}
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

function Visibility({ state }: { state: StudioState }) {
  const { book, change } = state;
  const row = state.shelf.rows.find((r) => r.key === book.key);
  return (
    <>
      {" "}
      {row?.link && (book.audience === "link" || !book.audience) ? (
        <div className="notice">
          {a.link} <button onClick={() => change({ audience: "public" })}>{a.publish}</button>{" "}
          <button onClick={() => change({ audience: "private" })}>{a.mine}</button>
        </div>
      ) : (
        <Audience
          guest={!state.shelf.owner}
          privateList={book.audience !== "public"}
          change={(hide) => change({ audience: hide ? "private" : "public" })}
        />
      )}
      {book.audience === "public" && filtered(book) && <p role="alert">{a.restricted}</p>}
    </>
  );
}
