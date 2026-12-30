import { useState } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";
import { dragCover } from "./flight";

function VisitorCover({ game }: { game: Props["games"][number] }) {
  const [open, show] = useState(false);
  return (
    <>
      <button className="jacket" onClick={() => show(true)}>
        <Art g={game} />
      </button>
      {open && (
        <dialog
          aria-label={game.name}
          onCancel={() => show(false)}
          ref={(el) => {
            if (el && !el.open) el.showModal();
          }}
        >
          <Caption g={game} />
          <button onClick={() => show(false)}>{t.close}</button>
        </dialog>
      )}
    </>
  );
}

export function Board({ games, book, patch, edit, picture, shared }: Props) {
  const [pages, turn] = useState<Record<number, number>>({});
  const [selected, pick] = useState(0);
  function assign(id: number, tier: number) {
    if (id) patch(id, { tier });
    else edit(true);
    pick(0);
  }
  const choice = games.find((g) => g.id === selected);
  return (
    <div className="rankboard">
      {choice && !picture && (
        <div className="floatpick">
          <strong>{choice.name}</strong>
          {book.groups.map((g, i) => (
            <button key={i} style={{ color: g.colour }} onClick={() => assign(selected, i)}>
              {g.name}
            </button>
          ))}
          <button onClick={() => assign(selected, -1)}>{t.unsorted}</button>
          <button aria-label={t.close} onClick={() => pick(0)}>
            ×
          </button>
        </div>
      )}
      {[...book.groups.keys(), -1].map((n) => {
        const group = book.groups[n],
          items = games.filter((g) => g.tier === n);
        if (!group && !items.length) return null;
        const per = 60;
        const page = Math.min(pages[n] ?? 0, Math.max(0, Math.ceil(items.length / per) - 1));
        return (
          <div className="lane" data-drop={n} key={n} style={{ color: group?.colour }}>
            <button
              disabled={shared || picture}
              className="letter"
              data-long={(group?.name.length ?? 10) > 2 || undefined}
              onClick={() => assign(selected, n)}
            >
              {group?.name ?? t.unsorted}
            </button>
            <div>
              {items.slice(page * per, (page + 1) * per).map((g) =>
                shared ? (
                  <VisitorCover game={g} key={g.id} />
                ) : (
                  <button
                    key={g.id}
                    data-flight={g.id}
                    disabled={picture}
                    className="jacket movable"
                    aria-pressed={g.id === selected}
                    title={g.name + " " + g.note}
                    onClick={() => pick(g.id === selected ? 0 : g.id)}
                    onPointerDown={(e) => dragCover(e, (tier) => assign(g.id, tier))}
                  >
                    <Art g={g} />
                  </button>
                ),
              )}
              {items.length > per && (
                <div className="steps">
                  <button disabled={!page} onClick={() => turn({ ...pages, [n]: page - 1 })}>
                    {t.previous}
                  </button>
                  {page + 1} / {Math.ceil(items.length / per)}
                  <button disabled={(page + 1) * per >= items.length} onClick={() => turn({ ...pages, [n]: page + 1 })}>
                    {t.forward}
                  </button>
                </div>
              )}
            </div>
            <small>{items.length || ""}</small>
          </div>
        );
      })}
    </div>
  );
}

export function Grid({ games, book, change, picture, shared }: Props) {
  const [first, set] = useState(-1),
    [page, turn] = useState(0);

  const per = 40,
    offset = page * per,
    chunk = games.slice(offset, offset + per);
  const cols = chunk.length <= 3 ? chunk.length : chunk.length <= 9 ? 3 : chunk.length <= 16 ? 4 : Math.ceil(Math.sqrt(chunk.length * 1.35));
  function swap(a: number, b: number) {
    const items = book.items.slice();
    [items[a], items[b]] = [items[b]!, items[a]!];
    change({ items });
    set(-1);
  }

  return (
    <>
      <div
        className="tiles"
        style={{
          gridTemplateColumns: "repeat(" + cols + ",1fr)",
          maxWidth: Math.min(cols * 180, Math.max(435, (cols * 422) / Math.ceil(chunk.length / cols))),
        }}
      >
        {chunk.map((g, i) =>
          shared ? (
            <VisitorCover key={g.id} game={g} />
          ) : (
            <button
              key={g.id}
              disabled={picture}
              className="jacket movable"
              data-drop={offset + i}
              data-flight={g.id}
              title={g.name + " " + g.note}
              aria-pressed={!picture && first === offset + i}
              onPointerDown={(e) => dragCover(e, (b) => swap(offset + i, b))}
              onClick={() => {
                if (first < 0) set(offset + i);
                else swap(first, offset + i);
              }}
            >
              <Art g={g} />
            </button>
          ),
        )}
      </div>
      {first >= 0 && !picture && (
        <button className="cancelpick" onClick={() => set(-1)}>
          {games[first]!.name} · {t.swap} … ×
        </button>
      )}
      {games.length > per && (
        <div className="lp-pages">
          {Array.from({ length: Math.ceil(games.length / per) }, (_, i) => (
            <button key={i} aria-pressed={i === page} onClick={() => turn(i)}>
              {i + 1}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
