import { Link } from "react-router";
import { useState } from "react";
import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { useAnswer } from "../taste/ask";
import { refusal } from "../texts/list-refusal";
import { audience as a } from "../texts/public-lists";
import { labels as t } from "../texts/custom-lists";
import type { StudioState } from "./studio";
import type { Book } from "./model";
import { download } from "./download";
import { Earlier } from "./earlier";
import { fullLink } from "./sync";
import Sharing from "./sharing";
import { Art } from "./art";
import "./mine.css";

export default function Mine({ state }: { state: StudioState }) {
  const { books, shelf } = state;
  const linked = new Map(shelf.rows.map((r) => [r.key, r.link]));
  const published = books.filter((b) => linked.get(b.key) && b.audience === "public");
  const drafts = books.filter((b) => !linked.get(b.key));
  const old = books.filter((b) => linked.get(b.key) && b.audience !== "public");
  return (
    <div className="mine">
      <header>
        <h1>{t.lists}</h1>
        <Link to="/lists?edit" state={{ source: "new" }}>
          + {t.new}
        </Link>
      </header>
      <Link className="discover" to="/lists?browse=0">
        {a.browse} →
      </Link>
      <Earlier state={state} />
      <Group name={a.drafts} state={state} books={drafts} />
      <Group name={a.published} state={state} books={published} />
      <Group name={a.unlisted} state={state} books={old} />
      {!!books.length && (
        <button className="export-all" onClick={() => download(books)}>
          {t.exportLists}
        </button>
      )}
    </div>
  );
}
function Group({ books, name, state }: { books: Book[]; name: string; state: StudioState }) {
  const [from, go] = useState(0);
  const start = Math.min(from, Math.max(0, Math.floor((books.length - 1) / 12) * 12));
  const batch = books.slice(start, start + 12);
  const games = [...new Set(batch.flatMap((b) => b.items.slice(0, 6).map((g) => g.id)))];
  const { data } = useAnswer("cards", games.length ? EMPTY_FORM : null, { games });
  const refused = new Set(state.shelf.rows.filter((r) => r.refused).map((r) => r.key));
  const byId = new Map(data?.map((g) => [g.id, g]));
  if (!books.length) return null;
  return (
    <section>
      <h2>
        {name} <small>{books.length}</small>
      </h2>
      {batch.map((book) => (
        <article key={book.key} aria-label={book.title || t.new}>
          <Link to="/lists" state={{ list: book.key }}>
            <div className="stack" aria-hidden="true">
              {book.items.slice(0, 6).map(({ id }) => {
                const g = byId.get(id);
                return g ? <Art key={id} g={g} /> : <span key={id} className="blank" />;
              })}
            </div>
            <div>
              <h3>{book.title || t.new}</h3>
              <small>
                {t.names[book.design]} · {book.items.length} {book.items.length === 1 ? t.game : t.games}
                {refused.has(book.key) && " · " + refusal.here}
              </small>
            </div>
          </Link>
          <div className="mine-actions">
            <Link to="/lists?edit" state={{ list: book.key }}>
              {t.edit}
            </Link>
            <Sharing compact state={{ book, shelf: state.shelf, trip: null, full: fullLink(state.shelf.rows.find((r) => r.key === book.key)) }} />
          </div>
        </article>
      ))}
      {books.length > 12 && (
        <div className="steps">
          <button disabled={!start} onClick={() => go(start - 12)}>
            {t.previous}
          </button>
          {start + 1}–{start + batch.length} / {books.length}
          <button disabled={start + 12 >= books.length} onClick={() => go(start + 12)}>
            {t.forward}
          </button>
        </div>
      )}
    </section>
  );
}
