import { Sharing } from "../lists/sharing";
import { PageHead } from "../components/page-head";
import { useTaste, ownerOf, useIsHere } from "../taste/store";
import { catalogKey } from "../taste/catalog";
import { ownLists, wantedIn } from "../taste/own-lists";
import { fromSteam } from "../taste/imported";
import { labels as t } from "../texts/custom-lists";
import { labels } from "../texts/list-links";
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
  const { books, pending, setPending, open, cards, picture, book, discard, read, edit, editing, count, show } = state;
  const lib = (
    <>
      {books.map((b, i) => (
        <option value={i} key={i}>
          {b.title || t.new} · {b.items.length}
        </option>
      ))}
    </>
  );
  return (
    <>
      {" "}
      {pending && (
        <dialog
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
          onCancel={() => setPending(undefined)}
        >
          <h2>{cards.get(pending)?.name}</h2>
          <p>{labels.add}</p>
          {books.map((b, i) => (
            <button key={i} onClick={() => open(i)}>
              {b.title || t.new} · {b.items.length}
            </button>
          ))}
          <button onClick={() => open(books.length, make("", []))}>＋ {t.new}</button>
          <button onClick={() => setPending(undefined)}>{t.close}</button>
        </dialog>
      )}
      {!picture && (
        <div className="tools">
          {books.length > 0 && (
            <select aria-label={t.lists} value={books.indexOf(book)} onChange={(e) => open(+e.target.value)}>
              {lib}
            </select>
          )}
          <button onClick={() => open(books.length, make("", []))}>＋ {t.new}</button>
          {editing && books.length > 0 && (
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
          <select aria-label={t.design} value={book.design} onChange={(e) => state.choose(+e.target.value)}>
            {t.names.map((name, i) => (
              <option key={i} value={i}>
                {name}
              </option>
            ))}
          </select>
          <button
            aria-pressed={state.plain}
            onClick={() => {
              read(!state.plain);
              edit(false);
            }}
          >
            {t.plain}
          </button>
          <button disabled={!count} onClick={() => show(true)}>
            {t.picture}
          </button>
          <button
            className="primary"
            onClick={() => {
              edit(!editing);
              read(false);
            }}
          >
            {editing ? t.done : t.edit}
          </button>
        </div>
      )}
    </>
  );
}
function Studio(props: Source) {
  const state = useStudio(props);

  const { book, failure, error, problem, editing, picture, undo, show } = state;

  return (
    <div className="studio" data-picture={picture || undefined}>
      <Controls state={state} /> {failure && <p role="alert">{t.failed}</p>}
      {error && (
        <button onClick={() => problem(false)}>
          {t.error} · {t.retry}
        </button>
      )}
      <div className={editing && !picture ? "split" : ""}>
        {editing && !picture && <Editor key={book.key} state={state} />}
        <Presentation {...state} />
      </div>
      {undo && !picture && (
        <button className="undo" onClick={undo}>
          {t.removed} · {t.undo}
        </button>
      )}
      {picture && (
        <button className="exit" onClick={() => show(false)}>
          {t.back}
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
