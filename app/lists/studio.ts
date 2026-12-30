import { useEffect, useState, useRef } from "react";
import { useLibrary } from "./library";
import { useLocation, useNavigate } from "react-router";
import { EMPTY_FORM } from "../../core/taste/verdicts.ts";
import { askOnce, useAnswer } from "../taste/ask";
import { labels as t } from "../texts/custom-lists";
import { make, type Game, type Book, type Entry } from "./model";

export type Source = { own: number[]; want: number[] };
export type StudioState = ReturnType<typeof useStudio>;
function useCards(book: Book, pending: number | undefined) {
  const [cards, setCards] = useState(new Map<number, Pick<Game, "id" | "name" | "coverImageId" | "releaseYear">>());
  const [error, problem] = useState(false);
  const ids = [...book.items.map((i) => i.id), ...(pending ? [pending] : [])].filter((id) => !cards.has(id));
  const missing = ids.slice(0, 500).join(",");
  useEffect(() => {
    if (!missing || error) return;
    const stop = new AbortController();
    const games = missing.split(",").map(Number);
    askOnce("cards", EMPTY_FORM, { games }, stop.signal).then(
      (result) => {
        if (stop.signal.aborted) return;
        setCards((old) => {
          const next = new Map(old);
          for (const id of games) next.set(id, { id, name: "#" + id, coverImageId: null, releaseYear: null });
          for (const g of result) next.set(g.id, g);
          return next;
        });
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
  const [start] = useState(() => location.state as { add?: number; source?: string; copy?: Book } | null);
  const [pending, setPending] = useState(start?.add);
  const { books, write, failure, shelf } = useLibrary();
  const [draft, setDraft] = useState(() => make("", []));
  const [active, select] = useState(() => (start?.source ? draft.key : (books[0]?.key ?? draft.key)));
  const book = books.find((b) => b.key === active) ?? books[0] ?? draft;
  const created = useRef(false);
  useEffect(() => {
    if (start?.source && !created.current) {
      const mine = start.source === "own";
      const seeded = { ...(start.copy ?? make(mine ? t.own : t.want, mine ? own : want)), key: draft.key };
      write([...books, seeded]);
      created.current = true;
    }
  }, [start, own, want, draft, books, write]);
  useEffect(() => {
    if (location.state) nav(location.pathname + location.search, { replace: true, state: null });
  }, [location, nav]);
  return { book, books, active, write, select, setDraft, start, pending, setPending, failure, shelf };
}
function useHistory({ book, books, write, select, setDraft }: ReturnType<typeof useBooks>, edit: (on: boolean) => void) {
  type Removed = { key: string; item: Entry; at: number } | { book: Book; at: number };
  const [history, record] = useState<Removed[]>([]);
  function remember(v: Removed) {
    record([...history.slice(-49), v]);
  }
  function undo() {
    const last = history.at(-1);
    if (!last) return;
    record(history.slice(0, -1));
    if ("book" in last) {
      const next = books.slice();
      next.splice(last.at, 0, last.book);
      write(next);
      select(last.book.key);
    } else {
      write(
        books.map((b) => {
          if (b.key !== last.key || b.items.some((g) => g.id === last.item.id)) return b;
          const items = b.items.slice();
          items.splice(last.at, 0, last.item);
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
    edit(!rest.length);
  }

  return { undo: history.length ? undo : null, remember, discard };
}
function useFind() {
  const [query, search] = useState("");
  const [term, ask] = useState("");
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const timer = setTimeout(() => ask(query.trim()), 140);
    return () => clearTimeout(timer);
  }, [query]);
  const answer = useAnswer("named", term.length >= 2 ? EMPTY_FORM : null, { text: term });
  const hits = answer.data?.text === query.trim() ? answer.data.games : [];

  return { input, search, term, query, answer, hits };
}
export function useStudio(source: Source) {
  const library = useBooks(source);
  const { book, books, active, write, select, start, pending, setPending, failure, shelf } = library;
  const [editing, edit] = useState(!!start?.source || !books.length);
  const [plain, read] = useState(false),
    [picture, show] = useState(false);
  const history = useHistory(library, edit);
  const find = useFind();
  const { input, search } = find;
  const { cards, error, problem } = useCards(book, pending);
  function change(update: Partial<Book>) {
    const next = { ...book, ...update };
    select(next.key);
    write(books.includes(book) ? books.map((b) => (b === book ? next : b)) : [...books, next]);
  }
  function patch(id: number, p: Partial<Entry>) {
    change({ items: book.items.map((g) => (g.id === id ? { ...g, ...p } : g)) });
  }
  function open(i: number, newBook?: Book) {
    const all = newBook ? [...books, newBook] : books.slice();
    const b = all[i]!;
    if (pending && !b.items.some((g) => g.id === pending)) all[i] = { ...b, items: [...b.items, { id: pending, note: "", tier: -1 }] };
    write(all);
    select(b.key);
    setPending(undefined);
    search("");
    read(false);

    edit((!!newBook && !newBook.items.length) || !!pending);
    window.scrollTo(0, 0);
  }
  function add(id: number) {
    if (!book.items.some((g) => g.id === id)) change({ items: [...book.items, { id, note: "", tier: -1 }] });
    input.current?.focus();
    input.current?.select();
  }
  const variant = book.design;
  function choose(n: number) {
    change({ design: n });
    read(false);
  }
  const games = book.items.map((item) => ({ ...(cards.get(item.id) ?? { name: "…", coverImageId: null, releaseYear: null }), ...item }));
  const count = games.length;
  function move(from: number, to: number) {
    if (from === to || to < 0 || to >= count) return;
    const items = book.items.slice();
    items.splice(to, 0, items.splice(from, 1)[0]!);
    change({ items });
  }

  return {
    ...source,
    ...find,
    open,
    add,
    move,
    book,
    books,
    active,
    variant,
    count,
    change,
    patch,
    games,
    ...history,
    pending,
    setPending,
    editing,
    edit,
    plain,
    read,
    picture,
    show,
    choose,
    error,
    problem,
    cards,
    failure,
    shelf,
  };
}
