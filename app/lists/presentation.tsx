import { useLayoutEffect } from "react";
import { Reading, Poster } from "./poster";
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
  const spot = props.spot?.book === book.key ? props.spot : undefined;
  useLayoutEffect(() => {
    const page = stage.current?.closest(".page");
    if (!spot || !page) return;
    // After a reload the flight can frame a list before its styles arrive.
    // The temporary document is then too short for the saved scroll offset.
    let frame = requestAnimationFrame(function restore() {
      if (page.hasAttribute("data-lies")) return;
      if (page.hasAttribute("data-framed")) {
        frame = requestAnimationFrame(restore);
        return;
      }
      scrollTo({ top: spot.top, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [spot, stage]);
  return (
    <Reading value={{ book: book.key, plain, picture }}>
      <div ref={stage} className="print">
        {!props.editing && <h1>{book.title.trim() || t.new}</h1>}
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
                <Poster game={g} className="plain-game" list="">
                  {g.name}
                </Poster>{" "}
                · {g.releaseYear} {book.groups[g.tier]?.name}
              </li>
            ))}
          </ol>
        ) : (
          <View key={book.key + "-" + book.design + "-" + games.length + "-" + props.selected + "-" + !!props.editing} {...props} spot={spot} />
        )}
        {picture && <footer>{t.site}</footer>}
      </div>
    </Reading>
  );
}
