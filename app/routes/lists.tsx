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
  const { picture, book, edit, editing, show } = state;
  useEffect(() => {
    if (!picture) return;
    function close(e: KeyboardEvent) {
      if (e.key === "Escape") show(false);
    }
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [picture, show]);
  if (picture)
    return (
      <div className="tools">
        <button className="primary" onClick={() => show(false)}>
          {t.back}
        </button>
      </div>
    );
  return (
    <div className="tools list-bar" data-writing={editing || undefined}>
      <Link to="/lists?mine">← {t.lists}</Link>
      {editing && !!state.count && (
        <select aria-label={t.design} value={state.variant} onChange={(e) => state.choose(+e.target.value)}>
          {designs.map((i) => (
            <option key={i} value={i}>
              {t.names[i]}
            </option>
          ))}
        </select>
      )}
      {editing ? (
        <Actions state={state} />
      ) : (
        <div className="reading-modes">
          <Views state={state} />
        </div>
      )}
      {!editing && !state.shelf.owner && <small>{t.local}</small>}
      <button
        className="finish"
        onClick={() => {
          state.read(false);
          edit(!editing);
        }}
      >
        {editing ? t.done : t.edit}
      </button>
      <Suspense>
        <Sharing key={book.key} state={state} />
      </Suspense>
    </div>
  );
}
function Views({ state }: { state: StudioState }) {
  return (
    <>
      <button
        aria-pressed={state.plain}
        onClick={() => {
          state.read(!state.plain);
          state.edit(false);
        }}
      >
        {t.plain}
      </button>
      <button
        onClick={() => {
          state.read(false);
          state.show(true);
        }}
      >
        {t.picture}
      </button>
    </>
  );
}
function Actions({ state }: { state: StudioState }) {
  const { books, book, open, discard } = state;
  return (
    <>
      <button className="manage" aria-label={t.manage} title={t.manage} popoverTarget="list-actions">
        •••
      </button>
      <div popover="auto" id="list-actions">
        <button
          onClick={(e) => {
            e.currentTarget.parentElement?.hidePopover();
            open(books.length, make("", []));
          }}
        >
          + {t.new}
        </button>
        {!!state.count && <Views state={state} />}
        {!!books.length && (
          <button
            onClick={(e) => {
              e.currentTarget.parentElement?.hidePopover();
              download(books);
            }}
          >
            {t.exportLists}
          </button>
        )}
        {books.includes(book) && (
          <button
            onClick={(e) => {
              e.currentTarget.parentElement?.hidePopover();
              discard();
            }}
          >
            {t.discard}
          </button>
        )}
      </div>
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
      {!editing && !picture && <Earlier state={state} />}
      <Controls state={state} />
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
