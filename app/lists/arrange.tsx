import { useState } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, type Props } from "./art";
import { dragCover } from "./flight";

export function Board({ games, book, patch, edit, picture, shared }: Props) {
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
      {[0, 1, 2, 3, 4, 5, -1].map((n) => {
        const group = book.groups[n],
          items = games.filter((g) => g.tier === n);
        if (!group && !items.length) return null;
        return (
          <div className="lane" data-drop={n} key={n} style={{ color: group?.colour }}>
            <button disabled={shared} className="letter" data-long={(group?.name.length ?? 10) > 2 || undefined} onClick={() => assign(selected, n)}>
              {group?.name ?? t.unsorted}
            </button>
            <div>
              {items.map((g) => (
                <button
                  key={g.id}
                  data-flight={g.id}
                  disabled={shared}
                  className="jacket movable"
                  aria-pressed={g.id === selected}
                  title={g.name + " " + g.note}
                  onClick={() => pick(g.id === selected ? 0 : g.id)}
                  onPointerDown={(e) => dragCover(e, (tier) => assign(g.id, tier))}
                >
                  <Art g={g} />
                </button>
              ))}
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
        {chunk.map((g, i) => (
          <button
            key={g.id}
            disabled={shared}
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
        ))}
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
