import { takeTrip } from "./after-login";
import type { Spot } from "./poster";
import { fullLink } from "./sync";
import { identified, MAX_TIERS, type Tier } from "../../core/lists.ts";
import { startTransition, useEffect, useLayoutEffect, useState, useRef } from "react";
import { useLibrary } from "./library";
import { useLocation, useNavigate } from "react-router";
import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { askOnce } from "../taste/ask";
import { noteEvent } from "../insight.ts";
import { labels as t } from "../texts/custom-lists";
import { make, type Game, type Book, type Entry } from "./model";

export type Source = { own: number[]; want: number[] };
export type StudioState = ReturnType<typeof useStudio>;
function useCards(book: Book) {
  const [cards, setCards] = useState(new Map<number, Pick<Game, "id" | "slug" | "name" | "coverImageId" | "releaseYear">>());
  const [error, problem] = useState(false);
  const ids = book.items.map((i) => i.id).filter((id) => !cards.has(id));
  const missing = ids.slice(0, 500).join(",");
  useEffect(() => {
    if (!missing || error) return;
    const stop = new AbortController();
    const games = missing.split(",").map(Number);
    askOnce("cards", EMPTY_FORM, { games }, stop.signal).then(
      (result) => {
        if (stop.signal.aborted) return;
        // An answer can arrive while a key press is on its way to the page. Drawn at once, it would put the old text back.
        startTransition(() =>
          setCards((old) => {
            const next = new Map(old);
            for (const id of games) next.set(id, { id, name: "#" + id, slug: "", coverImageId: null, releaseYear: null });
            for (const g of result) next.set(g.id, g);
            return next;
          }),
        );
      },
      () => {
        if (!stop.signal.aborted) problem(true);
      },
    );
    return () => stop.abort();
  }, [missing, error]);
  return { cards, error, problem };
}
function useBooks({ own, want }: Source) {
  const nav = useNavigate(),
    location = useLocation();
  const [start] = useState(
    () => location.state as { edit?: boolean; source?: string; game?: number; copy?: Book; spot?: Spot; list?: string; cancel?: string } | null,
  );
  const { books, write, failure, shelf } = useLibrary();
  const [draft, setDraft] = useState(() => make("", []));
  const [trip] = useState(() => new URLSearchParams(location.search).get("share"));
  const [resume] = useState(() => (trip ? shelf.rows.find((r) => r.share?.trip === trip) : undefined));
  const [active, select] = useState(() =>
    start?.source ? draft.key : (start?.spot?.book ?? start?.list ?? resume?.key ?? books[0]?.key ?? draft.key),
  );
  const book = books.find((b) => b.key === active) ?? books[0] ?? draft;
  const created = useRef(false);
  // Before anybody can type: until the new list is there the first one is open, and would get its title.
  useLayoutEffect(() => {
    if (start?.source && !created.current) {
      const mine = start.source === "own";
      const seeded: Book = {
        ...(start.copy ?? (start.source === "new" ? make("", start.game ? [start.game] : []) : make(mine ? t.own : t.want, mine ? own : want))),
        audience: "private",
        key: draft.key,
      };
      write([...books, seeded]);
      noteEvent("list_created", { source: start.source });
      created.current = true;
    }
  }, [start, own, want, draft, books, write]);
  const [entry, entered] = useState(location.key);
  if (entry !== location.key) {
    entered(location.key);
    if (location.state?.list) select(location.state.list);
  }
  useEffect(() => {
    if (location.state?.cancel && !shelf.owner) void takeTrip(location.state.cancel, null).catch(() => {});
    if (location.state?.cancel || (location.search.includes("share=") && shelf.owner)) {
      void nav(location.pathname, { replace: true, state: { list: active } });
    }
  }, [active, location, nav, shelf.owner]);
  const sharing = resume?.share?.state !== "cancelled" ? trip : null;
  return { trip: sharing, book, books, active, write, select, setDraft, start, failure, shelf };
}
function useHistory({ book, books, write, select, setDraft, shelf }: ReturnType<typeof useBooks>, edit: (on: boolean) => void) {
  type Removed =
    | { key: string; group: Tier; at: number; members: number[] }
    | { key: string; item: Entry; at: number; groupId?: string }
    | { book: Book; at: number };
  const [history, record] = useState<Removed[]>([]);
  function remember(v: Removed) {
    record([...history.slice(-49), v]);
  }
  function undo() {
    const last = history.at(-1);
    if (!last) return;
    if ("item" in last && fullLink(shelf.rows.find((r) => r.key === last.key))) {
      select(last.key);
      return;
    }
    if ("group" in last && books.some((b) => b.key === last.key && b.groups.length >= MAX_TIERS)) return;
    record(history.slice(0, -1));
    if ("book" in last) {
      const next = books.slice();
      next.splice(last.at, 0, last.book);
      write(next);
      select(last.book.key);
    } else {
      write(
        books.map((b) => {
          if (b.key !== last.key) return b;
          if ("group" in last) {
            if (b.groups.length >= MAX_TIERS) return b;
            const groups = b.groups.map(identified);
            const at = Math.min(last.at, groups.length);
            groups.splice(at, 0, identified(last.group, at));
            const members = new Set(last.members);
            const items = b.items.map((g) => ({ ...g, tier: g.tier === -1 && members.has(g.id) ? at : g.tier >= at ? g.tier + 1 : g.tier }));
            return { ...b, groups, items };
          }
          if (b.items.some((g) => g.id === last.item.id)) return b;
          const items = b.items.slice();
          items.splice(last.at, 0, { ...last.item, tier: b.groups.map(identified).findIndex((g) => g.id === last.groupId) });
          return { ...b, items };
        }),
      );
      select(last.key);
    }
  }
  function discard() {
    const at = books.indexOf(book);
    if (at < 0) return;
    remember({ book, at });
    const rest = books.filter((b) => b !== book);
    write(rest);
    select(rest[0]?.key ?? "");
    setDraft(make("", []));
    edit(true);
  }

  return { undo: history.length ? undo : null, remember, discard };
}
function useOrder(book: Book, cards: ReturnType<typeof useCards>["cards"], change: (p: Partial<Book>) => void) {
  const [drag, preview] = useState<{ key: string; id: number; to: number } | null>(null);
  const count = book.items.length;
  function reordered(id: number, to: number) {
    const from = book.items.findIndex((g) => g.id === id);
    if (from < 0 || from === to || to < 0 || to >= count) return book.items;
    const items = book.items.slice();
    items.splice(to, 0, items.splice(from, 1)[0]!);
    return items;
  }
  const [selected, focus] = useState<{ key: string; to: number }>();
  const visible = drag?.key === book.key ? reordered(drag.id, drag.to) : book.items;
  const games = visible.map((item) => ({ ...(cards.get(item.id) ?? { name: "…", slug: "", coverImageId: null, releaseYear: null }), ...item }));
  function move(id: number, to: number, strip = false) {
    const items = reordered(id, to);
    if (items === book.items) return;
    if (!strip && book.design === 2) focus({ key: book.key, to });
    change({ items });
  }

  return {
    games,
    count,
    move,
    drag,
    preview,
    selected: selected?.key === book.key ? selected.to : undefined,
    dragging: drag?.key === book.key ? drag.to : undefined,
    reset: () => focus(undefined),
  };
}
// The address represents the mode. Only the history entry knows the private list.
function useMode(library: ReturnType<typeof useBooks>) {
  const { book, books } = library;
  const location = useLocation(),
    nav = useNavigate();
  const query = new URLSearchParams(location.search);
  // A first sync may fill an empty library before the router has replaced
  // this entry with ?edit. Keep the editor open throughout that transition.
  const [openedEmpty] = useState(() => (!books.length ? location.key : null));
  const fresh =
    !!location.state?.source ||
    ((!books.length || location.key === openedEmpty) && !query.has("mine") && !query.has("share") && !location.state?.list);
  const editing = query.has("edit") || fresh;
  useEffect(() => {
    if (!fresh) return;
    void nav("/lists?edit", { replace: true, state: { list: library.active }, preventScrollReset: true });
  }, [fresh, nav, library.active]);
  function edit(on: boolean, key = book.key) {
    if (on === editing && key === book.key) return;
    void nav(on ? "/lists?edit" : "/lists", { state: { list: key } });
  }
  return { editing, edit };
}
export function useStudio(source: Source) {
  const library = useBooks(source);
  const { book, books, active, write, select, start, failure, shelf } = library;
  const { editing, edit } = useMode(library);
  const [plain, read] = useState(!!start?.spot?.plain),
    [picture, show] = useState(!!start?.spot?.picture);
  const history = useHistory(library, edit);
  const input = useRef<HTMLInputElement>(null);
  const { cards, error, problem } = useCards(book);
  function change(update: Partial<Book>) {
    const next = { ...book, ...update };
    select(next.key);
    const exists = books.includes(book);
    if (!exists) noteEvent("list_created", { source: "draft" });
    write(exists ? books.map((b) => (b === book ? next : b)) : [...books, next]);
  }
  function patch(id: number, p: Partial<Entry>) {
    change({ ...(p.tier !== undefined ? { design: 0 } : {}), items: book.items.map((g) => (g.id === id ? { ...g, ...p } : g)) });
  }
  function open(i: number, newBook?: Book) {
    const all = newBook ? [...books, newBook] : books.slice();
    const b = all[i]!;
    if (newBook) noteEvent("list_created", { source: "new" });
    write(all);
    select(b.key);
    show(false);
    read(false);

    edit(!!newBook, b.key);
    window.scrollTo(0, 0);
  }
  const full = fullLink(shelf.rows.find((r) => r.key === book.key));
  function add(id: number) {
    if (full) return;
    if (!book.items.some((g) => g.id === id)) change({ items: [...book.items, { id, note: "", tier: -1 }] });
    input.current?.focus();
    input.current?.select();
  }
  const variant = book.design === 4 ? 1 : book.design;
  const order = useOrder(book, cards, change);
  function choose(n: number) {
    order.reset();
    if (!books.length) library.setDraft({ ...book, design: n });
    else change({ design: n });
    read(false);
  }
  return {
    ...source,
    write,
    trip: library.trip,
    spot: start?.spot,
    input,
    open,
    full,
    add,
    ...order,
    book,
    books,
    active,
    variant,
    change,
    patch,
    ...history,
    editing,
    edit,
    plain: !editing && plain,
    read,
    picture,
    show,
    choose,
    error,
    problem,
    failure,
    shelf,
  };
}
