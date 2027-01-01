import { audience as visibility } from "../texts/public-lists";
import { Earlier } from "../lists/earlier";
import { Link, useLocation } from "react-router";
import { lazy, Suspense, useEffect, useState } from "react";
import { retry } from "../lists/sync";
import { refusal } from "../texts/list-refusal";
import { again } from "../components/again.ts";
import { PageHead } from "../components/page-head";
import { useTaste, ownerOf, useIsHere } from "../taste/store";
import { catalogKey } from "../taste/catalog";
import { ownLists, wantedIn } from "../taste/own-lists";
import { fromSteam } from "../taste/imported";
import { labels as t } from "../texts/custom-lists";
import { make } from "../lists/model";
import { useStudio, type Source, type StudioState } from "../lists/studio";
import { designs, Formats } from "../lists/formats";
import { Presentation } from "../lists/presentation";
const Mine = lazy(again(() => import("../lists/mine")));
const Editor = lazy(again(() => import("../lists/editor")));
const Sharing = lazy(again(() => import("../lists/sharing")));
const Browse = lazy(again(() => import("../lists/browse")));
export default function Lists() {
  const location = useLocation();
  const browse = new URLSearchParams(location.search).has("browse");
  const mine = new URLSearchParams(location.search).has("mine") || !!location.state?.mine;

  const here = useIsHere();
  const { link, form, steam } = useTaste();
  const store = catalogKey("goodplay.lists." + ownerOf(link));
  const own = [...new Set([...Object.values(ownLists(form)).flat(), ...fromSteam(steam.games, form).map(([id]) => id)])];
  return (
    <main id="content" className="lp">
      <PageHead title={t.lists} path={null} />
      {here &&
        link?.is !== "joining" &&
        (browse ? (
          <Suspense>
            <Browse />
          </Suspense>
        ) : (
          <Studio key={store + String(mine)} own={own} want={wantedIn(form)} />
        ))}
    </main>
  );
}

function Controls({ state }: { state: StudioState }) {
  const { books, open, picture, book, discard, edit, editing, count, show } = state;
  useEffect(() => {
    if (!picture) return;
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [picture, show]);
  return (
    <>
      <div className="tools">
        <Link to="/lists?mine">← {t.lists}</Link>
        <button className="new-book" aria-label={"+ " + t.new} title={t.new} onClick={() => open(books.length, make("", []))}>
          +<span> {t.new}</span>
        </button>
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
        {count > 0 && !picture && (
          <Suspense>
            <Sharing key={book.key} state={state} />
          </Suspense>
        )}
        {!editing && !state.shelf.owner && <small>{t.local}</small>}
        <span />
        {count > 0 && <Views state={state} />}
        <button
          className={picture ? "" : editing ? "finish" : "primary"}
          onClick={() => {
            show(false);
            edit(picture || !editing);
            state.read(false);
          }}
        >
          {editing && !picture ? t.done : t.edit}
        </button>
      </div>
    </>
  );
}
function Views({ state }: { state: StudioState }) {
  const { show, picture, read, edit } = state;
  return (
    <>
      {state.editing && !picture && (
        <select aria-label={t.design} value={state.variant} onChange={(e) => state.choose(+e.target.value)}>
          {designs.map((i) => (
            <option key={i} value={i}>
              {t.names[i]}
            </option>
          ))}
        </select>
      )}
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
        aria-pressed={picture}
        onClick={() => {
          read(false);
          show(!picture);
        }}
      >
        {picture ? t.back : t.picture}
      </button>
    </>
  );
}

function Alerts({ state }: { state: StudioState }) {
  const { book, failure, error, problem, picture } = state;
  const { owner, rows } = state.shelf;
  const row = rows.find((r) => r.key === book.key);
  return (
    <>
      {failure && <p role="alert">{t.failed}</p>}
      {owner && row?.refused && !picture && (
        <p role="alert">
          {refusal.here}. {refusal[row.refused]} {row.refused !== "linked" && <button onClick={() => void retry(owner, book.key)}>{t.retry}</button>}
        </p>
      )}
      {!picture && state.full && row?.refused !== "linked" && <output>{t.full}</output>}
      {error && (
        <button onClick={() => problem(false)}>
          {t.error} · {t.retry}
        </button>
      )}
    </>
  );
}

function Studio(props: Source) {
  const state = useStudio(props);

  const location = useLocation();
  const [landing] = useState(() => new URLSearchParams(location.search).has("mine") || (!!location.state?.mine && !!state.books.length));
  if (landing)
    return (
      <Suspense>
        <Mine state={state} />
      </Suspense>
    );
  return <Workspace state={state} />;
}

function Workspace({ state }: { state: StudioState }) {
  const { book, editing, picture, undo } = state;
  const working = editing && !picture;
  const starting = working && !state.count;
  return (
    <div className="studio" data-picture={picture || undefined}>
      {starting && <PublicLink />}
      {!picture && <Earlier state={state} />}
      {!starting && <Controls state={state} />}
      <Alerts state={state} />
      <div className={starting ? "starting" : working ? "split" : ""}>
        <Suspense>
          {starting && (
            <>
              <h1>{book.title.trim() || t.new}</h1>
              <Formats state={state} />
            </>
          )}
          {editing && <Editor key={book.key} state={state} />}
        </Suspense>
        {!starting && <Presentation {...state} />}
      </div>
      {starting && state.books.length > 0 && <Controls state={state} />}
      {!starting && !picture && <PublicLink />}
      {working && undo && (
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

function PublicLink() {
  return (
    <Link className="discover" to="/lists?browse=0">
      {visibility.browse}
    </Link>
  );
}
