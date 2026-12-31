import { useRef, useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import type { Preview } from "../../core/accounts/discovery.ts";
import { ROOT } from "../../core/language.ts";
import { audience as t } from "../texts/public-lists";
import { labels } from "../texts/custom-lists";
import { SmallCover } from "../components/cover";
import { useLibrary } from "./library";
import "./browse.css";

const path = (game: number, page = 0) => "/lists?browse=" + game + "&page=" + page;

export default function Browse({ id }: { id?: number }) {
  const { search, state } = useLocation();
  const q = new URLSearchParams(search);
  const game = id ?? Number(q.get("browse"));
  const page = id ? 0 : Number(q.get("page"));
  const { shelf } = useLibrary();
  const own = new Set(shelf.rows.flatMap((row) => (row.link ? [row.link] : [])));
  const url = ROOT + "/public-lists?game=" + game + "&page=" + page + (id ? "&sample" : "");
  const { data, current, refresh } = useResults(url, state?.gallery);
  const Heading = id ? "h2" : "h1";
  return (
    <section className="public-books">
      <header>
        <Heading>{game ? t.heading : t.browse}</Heading>
        {id ? current?.more && <Link to={path(game)}>{t.see} →</Link> : <Link to="/lists">{labels.lists}</Link>}
      </header>
      {data === null ? (
        <button onClick={() => refresh.current()}>{t.retry}</button>
      ) : !current ? (
        <p>{t.wait}</p>
      ) : (
        <>
          {!current.lists.length &&
            (game ? (
              <Link to="/lists" state={{ source: "new", game }}>
                {t.none} →
              </Link>
            ) : (
              <p>{t.empty}</p>
            ))}
          {current.lists.map((list) => (
            <Link
              className="public-book"
              key={list.token}
              to={"/shared-list/" + list.token}
              state={{ gallery: true }}
              onClick={(e) => {
                if (e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey)
                  history.replaceState({ ...history.state, usr: { ...history.state?.usr, gallery: { url, top: scrollY } } }, "");
              }}
            >
              {game > 0 && <span>{list.tier ? list.tier + " " + t.tier : t.place + list.position}</span>}
              <div>
                {list.covers.map((cover, i) => (
                  <SmallCover key={i} imageId={cover} loading="lazy" />
                ))}
              </div>
              <strong>
                <bdi>{list.title}</bdi>
              </strong>
              <small>
                {labels.names[list.design]} · {list.count} {list.count === 1 ? labels.game : labels.games}
                {own.has(list.token) && <b> · {t.yours}</b>}
              </small>
            </Link>
          ))}
          {!id && (page > 0 || current.more) && (
            <div className="steps">
              {page > 0 && <Link to={path(game, page - 1)}>{labels.previous}</Link>} {t.page} {page + 1}{" "}
              {current.more && <Link to={path(game, page + 1)}>{labels.forward}</Link>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

function useResults(url: string, position?: { url: string; top: number }) {
  const refresh = useRef(() => {});
  const [data, set] = useState<{ url: string; lists: Preview[]; more: boolean } | null>();

  useEffect(() => {
    let request: AbortController;
    const load = () => {
      request?.abort();
      request = new AbortController();
      const { signal } = request;
      fetch(url, { cache: "no-store", signal, credentials: "omit" })
        .then(async (response) => {
          if (!response.ok) throw Error();
          const result = await response.json();
          if (!signal.aborted) set({ ...result, url });
        })
        .catch(() => {
          if (!signal.aborted) set(null);
        });
    };
    load();
    refresh.current = load;
    window.addEventListener("pageshow", load);
    window.addEventListener("focus", load);
    return () => {
      request.abort();
      window.removeEventListener("pageshow", load);
      window.removeEventListener("focus", load);
    };
  }, [url]);
  const current = data?.url === url ? data : undefined;
  const ready = !!current;
  const [back] = useState(() => position);
  useEffect(() => {
    if (!ready || back?.url !== url) return;
    const frame = requestAnimationFrame(() => scrollTo({ top: back.top, behavior: "instant" }));
    return () => cancelAnimationFrame(frame);
  }, [ready, url, back]);

  return { data, current, refresh };
}
