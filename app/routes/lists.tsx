import { useEffect } from "react";
import { retry } from "../lists/sync";
import { refusal } from "../texts/list-refusal";
import { SHARED_GAMES } from "../../core/lists.ts";
import { Sharing } from "../lists/sharing";
import { PageHead } from "../components/page-head";
import { useTaste, ownerOf, useIsHere } from "../taste/store";
import { catalogKey } from "../taste/catalog";
import { ownLists, wantedIn } from "../taste/own-lists";
import { fromSteam } from "../taste/imported";
import { labels as t } from "../texts/custom-lists";
import { make } from "../lists/model";
import { useStudio, type Source, type StudioState } from "../lists/studio";
import { Editor } from "../lists/editor";
import { Presentation } from "../lists/presentation";
export default function Lists() {
  const here = useIsHere();
  const { link, form, steam } = useTaste();
  const store = catalogKey("goodplay.lists." + ownerOf(link));
  const own = [...new Set([...Object.values(ownLists(form)).flat(), ...fromSteam(steam.games, form).map(([id]) => id)])];
  return (
    <main id="content" className="lp">
      <PageHead title={t.lists} path={null} />
      {here && link?.is !== "joining" && <Studio key={store} own={own} want={wantedIn(form)} />}
    </main>
  );
}

function Controls({ state }: { state: StudioState }) {
  const { books, open, picture, book, discard, read, edit, editing, count, show } = state;
  const refused = new Set(state.shelf.rows.filter((r) => r.refused).map((r) => r.key));
  useEffect(() => {
    if (!picture) return;
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [picture, show]);
  const lib = (
    <>
      {books.map((b, i) => (
        <option value={i} key={i}>
          {b.title || t.new} · {b.items.length}
          {refused.has(b.key) && " · " + refusal.here}
        </option>
      ))}
    </>
  );
  return (
    <>
      <div className="tools">
        {books.length > 0 && (
          <select aria-label={t.lists} value={books.indexOf(book)} onChange={(e) => open(+e.target.value)}>
            {lib}
          </select>
        )}
        <button onClick={() => open(books.length, make("", []))}>+ {t.new}</button>
        {editing && !picture && books.length > 0 && (
          <>
            <button aria-label={t.manage} popoverTarget="list-actions">
              •••
            </button>
            <div popover="auto" id="list-actions">
              <button onClick={() => download(books)}>{t.exportLists}</button>
              {books.includes(book) && (
                <button
                  onClick={(event) => {
                    event.currentTarget.parentElement?.hidePopover();
                    discard();
                  }}
                >
                  {t.discard}
                </button>
              )}
            </div>
          </>
        )}
        {count > 0 && <Sharing key={book.key} state={state} />}
        <span />
        <select aria-label={t.design} value={state.variant} onChange={(e) => state.choose(+e.target.value)}>
          {[0, 2, 1, 3].map((i) => (
            <option key={i} value={i}>
              {t.names[i]}
            </option>
          ))}
        </select>
        <button
          aria-pressed={state.plain}
          onClick={() => {
            show(false);
            read(!state.plain);
            edit(false);
          }}
        >
          {t.plain}
        </button>
        <button
          className={picture ? "primary" : ""}
          disabled={!count}
          aria-pressed={picture}
          onClick={() => {
            read(false);
            show(!picture);
          }}
        >
          {picture ? t.back : t.picture}
        </button>
        <button
          className={picture ? "" : "primary"}
          onClick={() => {
            show(false);
            edit(picture || !editing);
            read(false);
          }}
        >
          {editing && !picture ? t.done : t.edit}
        </button>
      </div>
    </>
  );
}
function Studio(props: Source) {
  const state = useStudio(props);

  const { book, failure, error, problem, editing, picture, undo } = state;

  const { owner, rows } = state.shelf;
  const row = rows.find((r) => r.key === book.key);
  return (
    <div className="studio" data-picture={picture || undefined}>
      <Controls state={state} /> {failure && <p role="alert">{t.failed}</p>}
      {owner && row?.refused && !picture && (
        <p role="alert">
          {refusal.here}. {refusal[row.refused]} <button onClick={() => void retry(owner, book.key)}>{t.retry}</button>
        </p>
      )}
      {!picture && book.items.length > SHARED_GAMES && <output>{t.tooMany}</output>}
      {error && (
        <button onClick={() => problem(false)}>
          {t.error} · {t.retry}
        </button>
      )}
      <div className={editing && !picture ? "split" : ""}>
        {editing && <Editor key={book.key} state={state} />}
        <Presentation {...state} />
      </div>
      {undo && !picture && (
        <button className="undo" onClick={undo}>
          {t.removed} · {t.undo}
        </button>
      )}
    </div>
  );
}

function download(books: StudioState["books"]) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([JSON.stringify(books, null, 2)], { type: "application/json" }));
  a.download = "goodplay.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
