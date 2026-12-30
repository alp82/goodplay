import { labels as t } from "../texts/custom-lists";
import type { Props } from "./art";
import { useFlight } from "./flight";
import { Board, Grid } from "./arrange";
import { TopList } from "./top-list";
import { Horizon } from "./horizon";
import "./lists.css";
import "./designs.css";

export function Presentation(props: Props & { plain: boolean }) {
  const stage = useFlight(props.book.design + "|" + props.games.map((g) => g.id + "." + g.tier).join(","));
  const { book, games, plain, picture, edit } = props;
  const View = [Board, Grid, TopList, Horizon][book.design] ?? Grid;
  return (
    <div ref={stage} className="print">
      <h1>{book.title.trim() || t.new}</h1>
      {!games.length ? (
        <button
          onClick={() => {
            edit(true);
            requestAnimationFrame(() => document.querySelector<HTMLInputElement>(".lp aside [type=search]")?.focus());
          }}
        >
          + {t.search}
        </button>
      ) : plain ? (
        <ol className="plain">
          {games.map((g) => (
            <li key={g.id}>
              {g.name} · {g.releaseYear} {book.groups[g.tier]?.name} <em>{g.note}</em>
            </li>
          ))}
        </ol>
      ) : (
        <View key={book.key + "-" + book.design + "-" + games.length + "-" + props.revealPosition} {...props} />
      )}
      {picture && <footer>{t.site}</footer>}
    </div>
  );
}
