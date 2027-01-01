import { useEffect, useRef, useState } from "react";
import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { PAGE_SIZE } from "../../core/catalog/query.ts";
import { inDigits } from "../../core/language.ts";
import { Cover } from "../components/cover";
import { askForMatches } from "../components/feel/use-answer.ts";
import type { Trait } from "../feel/atlas.server.ts";
import type { AtlasMatches } from "../feel/atlas-matches.server.ts";
import * as say from "../texts/atlas.ts";
import { answerMissing } from "../texts/fits.ts";
import { LOOK } from "../word-planet/groups.ts";
import { css } from "./controls";
import "./selection.css";

interface Props {
  game: number;
  words: Trait[];
  toggle: (word: Trait) => void;
  clear: () => void;
  results: boolean;
  show: (open: boolean) => void;
}

/** Never present an older count or its games under a new combination of words. */
function useMatches(game: number, words: Trait[], page: number) {
  const request = JSON.stringify({ keys: words.map((w) => w.key), page });
  const [last, read] = useState<{ request: string; reply: AtlasMatches | null }>();
  useEffect(() => {
    const controller = new AbortController();
    void askForMatches(game, request, controller.signal)
      .then(async (r) => (r.ok ? ((await r.json()) as AtlasMatches) : null))
      .catch(() => null)
      .then((reply) => {
        if (!controller.signal.aborted) read({ request, reply });
      });
    return () => controller.abort();
  }, [game, request]);
  return last?.request === request ? last.reply : undefined;
}

export function Selection({ game, words, toggle, clear, results, show }: Props) {
  const [page, go] = useState(0);
  const answer = useMatches(game, words, results ? page : 0);
  const row = useRef<HTMLDivElement>(null);
  const games = useRef<HTMLElement>(null);
  useEffect(() => {
    const line = row.current;
    if (line && words.length && !line.contains(document.activeElement)) line.scrollTop = line.scrollHeight;
  }, [words]);

  const one = words.length === 1;
  const message = one && !words[0]?.graded ? say.present : say.asStrong;
  const details = answer ? message(inDigits(answer.count), inDigits(answer.known)) : answer === null ? answerMissing : "…";
  const first = page * PAGE_SIZE;
  const end = first + (answer?.games.length ?? 0);
  function turn(next: number) {
    go(next);
    games.current?.focus({ preventScroll: true });
    games.current?.scrollTo(0, 0);
  }

  return (
    <>
      <aside className="gp-mix" aria-label={say.findGames}>
        <div className="gp-mix-inner">
          <div className="gp-selected" ref={row}>
            {words.map((word) => (
              <button
                key={word.key}
                type="button"
                onClick={({ currentTarget }) => {
                  const next = currentTarget.nextElementSibling ?? currentTarget.previousElementSibling;
                  if (next instanceof HTMLElement) next.focus({ preventScroll: true });
                  go(0);
                  toggle(word);
                }}
                style={css({ "--hue": LOOK[word.area].color })}
                aria-label={say.removeTrait(word.text)}
              >
                {word.text}
                <span aria-hidden="true">×</span>
              </button>
            ))}
          </div>
          <output className="gp-rarity">
            <span id="atlas-detail">{details}</span>
          </output>
          <button
            type="button"
            disabled={!results && !answer?.count}
            aria-expanded={results}
            onClick={() => {
              go(0);
              show(!results);
            }}
            className="gp-find"
          >
            {results ? say.backToTraits : say.findGames} <span aria-hidden="true">{results ? "↑" : "↓"}</span>
          </button>
          <button className="gp-clear" aria-label={one ? say.closeDetail : say.clearTraits} onClick={clear}>
            ×
          </button>
        </div>
      </aside>
      {results && (
        <section className="gp-matches" aria-label={say.matchingGames} ref={games} tabIndex={-1} aria-busy={answer === undefined}>
          {answer && (
            <ul>
              {answer.games.map((hit) => (
                <li key={hit.id}>
                  <Link to={gamePath(hit)} target="_blank" rel="noreferrer">
                    <Cover imageId={hit.cover} sizes="135px" name={hit.name} />
                    {hit.name}
                  </Link>
                </li>
              ))}
            </ul>
          )}
          {answer && answer.count > PAGE_SIZE && (
            <nav aria-label={say.matchingGames}>
              <button onClick={() => turn(page - 1)} disabled={!page} aria-label={say.previousGames}>
                ←
              </button>
              <span>
                {inDigits(first + 1)}–{inDigits(end)} / {inDigits(answer.count)}
              </span>
              <button onClick={() => turn(page + 1)} disabled={end >= answer.count} aria-label={say.nextGames}>
                →
              </button>
            </nav>
          )}
        </section>
      )}
    </>
  );
}
