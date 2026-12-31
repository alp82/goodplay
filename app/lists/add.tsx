import { fullLink } from "./sync";
import { Audience } from "./audience";
import { audience as a } from "../texts/public-lists";
import { useState, useRef, useLayoutEffect } from "react";
import type { Sayable } from "../corners/held.ts";
import { labels } from "../texts/list-links";
import { labels as t } from "../texts/custom-lists";
import { useLibrary } from "./library";
import { make, type Book } from "./model";
import "./add.css";

export type Picked = Sayable & { tile?: HTMLElement | null | undefined };

export default function Add({ game, close }: { game: Picked; close: () => void }) {
  const [hidden, hide] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useRef<HTMLInputElement>(null);
  const { books, write, failure, shelf } = useLibrary();
  useLayoutEffect(() => {
    dialog.current?.showModal();
  }, []);
  function leave() {
    close();
    game.tile?.focus({ preventScroll: true });
  }
  const done = () => dialog.current?.close();
  function add(book: Book) {
    const items = [...book.items, { id: game.id, note: "", tier: -1 }];
    write(
      books.map((b) => (b === book ? { ...b, items } : b)),
      done,
    );
  }
  return (
    <dialog className="list-picker" ref={dialog} onClose={leave} aria-labelledby="pick-list">
      <p>{labels.add}</p>
      <h2 id="pick-list">{game.name}</h2>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          const name = title.current?.value.trim();
          if (name) write([...books, { ...make(name, [game.id]), audience: hidden ? "private" : "public" }], done);
        }}
      >
        <input ref={title} aria-label={t.title} placeholder={t.title} maxLength={100} required pattern=".*\S.*" />
        <Audience privateList={hidden} guest={!shelf.owner} change={hide} />
        <button className="button">{t.new}</button>
      </form>
      {failure && <p role="alert">{t.failed}</p>}
      {books.map((b) => {
        const full = fullLink(shelf.rows.find((row) => row.key === b.key));
        const included = b.items.some((i) => i.id === game.id);
        return (
          <button type="button" key={b.key} className="button quiet" disabled={included || full} onClick={() => add(b)}>
            {included && "✓ "}
            {b.title || t.new} · {full && !included ? t.full : b.items.length} ·{" "}
            {b.audience === "public" ? a.visible : shelf.rows.find((r) => r.key === b.key)?.link ? a.unlisted : a.private}
          </button>
        );
      })}
      <button type="button" className="pill" onClick={done}>
        {t.close}
      </button>
    </dialog>
  );
}
