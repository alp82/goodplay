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
import { useHeaderMenu } from "../components/languages";
import { download } from "../lists/download";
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
        <ListMenu
          kind="design-picker"
          label={t.design}
          title={t.names[state.variant]!}
          options={designs.map((i) => ({ title: t.names[i]!, selected: state.variant === i, choose: () => state.choose(i) }))}
        />
      )}
      {editing ? (
        state.books.includes(book) && (
          <ListMenu
            kind="manage"
            title={t.manage}
            options={[
              { title: t.exportList, choose: () => download([book]) },
              { title: t.discard, choose: state.discard },
            ]}
          />
        )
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
function ListMenu({
  kind,
  title,
  label,
  options,
}: {
  kind: "manage" | "design-picker";
  title: string;
  label?: string;
  options: { title: string; selected?: boolean; choose: () => void }[];
}) {
  const menu = useHeaderMenu();
  function close() {
    const details = menu.current!;
    details.removeAttribute("open");
    details.querySelector("summary")?.focus();
  }
  function navigate(e: React.KeyboardEvent<HTMLElement>) {
    if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    const details = menu.current!;
    const items = Array.from(details.querySelectorAll("button"));
    const at = items.findIndex((b) => b === e.target);
    details.setAttribute("open", "");
    let next = (at + 1) % items.length;
    if (e.key === "ArrowUp") next = at < 1 ? items.length - 1 : at - 1;
    if (e.key === "Home") next = 0;
    if (e.key === "End") next = items.length - 1;
    items[next]?.focus();
  }
  return (
    <details ref={menu} className={"list-menu " + kind}>
      <summary onKeyDown={navigate} aria-label={label ? label + " · " + title : undefined}>
        {title}
      </summary>
      <div className="list-actions">
        {options.map((option) => (
          <button
            key={option.title}
            onKeyDown={navigate}
            aria-pressed={option.selected}
            onClick={() => {
              close();
              option.choose();
            }}
          >
            {option.title}
          </button>
        ))}
      </div>
    </details>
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

function Title({ state }: { state: StudioState }) {
  const { book, shelf, input, change } = state;
  const [empty, clear] = useState<string | null>(null);
  const live = book.audience === "public" && !!shelf.rows.find((r) => r.key === book.key)?.link;
  return (
    <input
      className="title"
      maxLength={100}
      aria-label={t.title}
      placeholder={t.placeholder}
      value={empty ?? book.title}
      onChange={({ target: { value } }) => {
        // Saving an empty title would end the public link for good, even in the middle of typing a new one.
        const waits = live && !value.trim();
        clear(waits ? value : null);
        if (!waits) change({ title: value });
      }}
      onBlur={() => clear(null)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && !event.nativeEvent.isComposing) input.current?.focus();
      }}
    />
  );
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
      {working && (
        <h1 className="list-heading" aria-label={book.title.trim() || t.new}>
          <Title key={book.key} state={state} />
          <svg aria-hidden="true" viewBox="0 0 24 24">
            <path d="M4 20l5-1L21 7l-4-4L5 15zM14 6l4 4" />
          </svg>
        </h1>
      )}
      <div className={starting ? "starting" : working ? "split" : ""}>
        <Suspense>
          {starting && <Formats state={state} />}
          {editing && <Editor key={book.key} state={state} Preview={Presentation} />}
        </Suspense>
        {!working && <Presentation {...state} />}
      </div>
      {working && undo && (
        <button className="undo" onClick={undo}>
          {t.removed} · {t.undo}
        </button>
      )}
    </div>
  );
}
