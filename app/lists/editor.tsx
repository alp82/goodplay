import { identified, filtered } from "../../core/lists.ts";
import { audience as a } from "../texts/public-lists";
import { Tiers } from "./tiers";
import { useState } from "react";
import { labels as t, sharing } from "../texts/custom-lists";
import { make } from "./model";
import type { StudioState } from "./studio";
import { useDrag } from "./reorder";
import { Publish } from "./sharing";
import { Finder } from "./finder";
import { Art } from "./art";
export default function Editor({ state }: { state: StudioState }) {
  const { book, change, own, want, open, books, games, variant } = state;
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
      <Finder state={state} />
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
      {variant === 0 && <Tiers state={state} />}
      <Visibility state={state} />
      <div className="status">
        <strong>
          {games.length} {games.length === 1 ? t.game : t.games}
        </strong>
        {!row?.refused && <small>{!state.shelf.owner && !row?.link ? t.local : row?.pending ? t.waiting : t.saved}</small>}
      </div>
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
                <small>{g.releaseYear}</small>
              </div>
              <span className="tier-picker" style={{ color: book.groups[g.tier]?.colour }}>
                <select
                  data-unranked={(g.tier === -1 && book.design === 0) || undefined}
                  title={book.groups[g.tier]?.name ?? t.unsorted}
                  aria-label={t.group + " " + g.name}
                  value={g.tier}
                  onChange={(e) => patch(g.id, { tier: +e.target.value })}
                >
                  <option value={-1} aria-label={t.unsorted}>
                    {book.design === 0 ? "?" : "–"}
                  </option>
                  {book.groups.map((v, index) => (
                    <option key={index} value={index}>
                      {v.name}
                    </option>
                  ))}
                </select>
              </span>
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
  if (row?.blocked)
    return (
      <div className="notice">
        {sharing.blocked} {book.audience !== "private" && <button onClick={() => change({ audience: "private" })}>{a.withdraw}</button>}
      </div>
    );
  return (
    <>
      {row?.link && (book.audience === "link" || !book.audience) ? (
        <div className="notice">
          {a.link} <Publish state={state} busy={filtered(book)} act={() => change({ audience: "public" })} />
        </div>
      ) : (
        <small className="visibility">{row?.link ? (book.design === 0 ? a.boardLive : a.live) : a.private}</small>
      )}
      {filtered(book) && <p role="alert">{a.restricted}</p>}
    </>
  );
}
