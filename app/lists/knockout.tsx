import { useState } from "react";
import { labels as t } from "../texts/custom-lists";
import { Art, Caption, type Props } from "./art";
type Draw = { remaining: number[]; winners: number[]; round: number };
function victory(draw: Draw, id: number) {
  const remaining = draw.remaining.slice(2),
    winners = [...draw.winners, id];
  return remaining.length < 2 ? { remaining: [...winners, ...remaining], winners: [], round: draw.round + 1 } : { ...draw, winners, remaining };
}
export function Knockout({ games, picture }: Props) {
  const [past, save] = useState<Draw[]>([]);
  const draw = past.at(-1) ?? { remaining: games.map((g) => g.id), winners: [], round: 1 };
  const { remaining, winners, round } = draw;
  const find = (id: number) => games.find((g) => g.id === id) ?? games[0]!;
  const final = remaining.length === 1;
  return (
    <div className="binary">
      <div className="roundline">
        {final ? t.crowned : remaining.length === 2 && !winners.length ? t.champion : t.round + " " + round} · {games.length - past.length} /{" "}
        {games.length}
      </div>
      <div className="duel">
        {remaining.slice(0, 2).map((id, i) => (
          <button
            key={i}
            onClick={() => {
              if (!final) save([...past, victory(draw, id)]);
            }}
          >
            <div className="challenger" key={id}>
              <Art g={find(id)} />
            </div>
            {!final && <strong>{find(id).name}</strong>}
            {i === 0 && !final && <span className="versus">{t.versus}</span>}
          </button>
        ))}
      </div>
      {final ? (
        <Caption g={find(remaining[0]!)} />
      ) : (
        <div className="waiting">
          {[...remaining.slice(2), ...winners].slice(0, 12).map((id) => (
            <span key={id} data-won={winners.includes(id) || undefined}>
              <Art g={find(id)} />
            </span>
          ))}
        </div>
      )}
      {!picture && (
        <div className="steps">
          <button disabled={!past.length} onClick={() => save(past.slice(0, -1))}>
            {t.undo}
          </button>
          {!!past.length && <button onClick={() => save([])}>{t.again}</button>}
        </div>
      )}
    </div>
  );
}
