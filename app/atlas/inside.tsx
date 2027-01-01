import { MOST_WISHES } from "../../core/feel/query.ts";
import { arriveFromStage } from "./arrival";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { countOf, overview, evening, close, credit } from "../texts/atlas.ts";
import type { OwnMatch } from "../taste/answers.server.ts";
import { LOOK, type Place } from "../word-planet/groups.ts";
import { addressOf } from "../components/arriving.ts";
import { SmallCover, coverAddress } from "../components/cover";
import { gameplay, backToGame } from "../texts/fits.ts";
import type { Trait } from "../feel/atlas.server.ts";
import { Sprite, fly } from "./sign";
import { Selection } from "./selection";
import { Spread } from "./spread";
import { css, Taste, Mark, useSwipe } from "./controls";
import "./inside.css";

const ink = (a: Place) => css({ "--tone": LOOK[a].color });
const areaName = (a: Place) => (a === "good" ? evening : LOOK[a].name);
const areasOf = (words: Trait[]) => [...new Set(words.map((w) => w.area))];
interface View {
  game: { id: number; name: string; coverImageId: string | null; scene: { imageId: string } | null };
  match?: OwnMatch | null;
  words: Trait[];
  start?: string;
  close: () => void;
}

const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Inside(p: View) {
  const { game } = p;
  const [failed, setFailed] = useState(false);
  const scene = failed ? null : game.scene;
  // Reuse the exact size the browser chose for the game behind us.
  const art = scene
    ? document.querySelector<HTMLImageElement>(".page:not([data-lies]) .scene-picture img")?.currentSrc || addressOf(scene.imageId, "1080p")
    : game.coverImageId && coverAddress(game.coverImageId);
  return (
    <>
      {art && <img className="gp-scene" data-fallback={!scene || undefined} src={art} alt="" onError={() => setFailed(true)} />}
      <Explore {...p} />
      <a className="gp-credit" href="https://www.igdb.com/" target="_blank" rel="noreferrer">
        {credit}
      </a>
    </>
  );
}

function GameHeader({ p, go }: { p: View; go: (word: Trait) => void }) {
  return (
    <header className="gp-head">
      <button onClick={p.close} aria-label={p.game.name + " · " + backToGame} className="gp-back">
        <span aria-hidden="true">‹</span>
        {p.game.coverImageId && <SmallCover imageId={p.game.coverImageId} alt="" />}
        <strong>{p.game.name}</strong>
      </button>
      <Taste match={p.match} words={p.words} go={go} />
      <button className="gp-close" aria-label={close} onClick={p.close}>
        ×
      </button>
    </header>
  );
}

function useAtlasKeys(active: boolean, turn: (delta: number) => void, back: () => void) {
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || !active) return;
      if (e.key === "Escape") {
        e.preventDefault();
        back();
        return;
      }
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
        e.preventDefault();
        turn(e.key === "ArrowRight" ? 1 : -1);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
}

function Explore(p: View) {
  const { words } = p;
  const first = words.find((w) => w.key === p.start);
  const [area, setArea] = useState(first?.area ?? words.find((w) => p.start === "area:" + w.area)?.area);
  const [picked, pick] = useState<Trait[]>(first ? [first] : []);
  const recent = picked.findLast((w) => w.area === area);
  function toggle(word: Trait) {
    if (picked.length === 1 && picked.includes(word)) {
      clear();
      return;
    }
    pick((items) => (items.includes(word) ? items.filter((w) => w !== word) : [...items, word].slice(-MOST_WISHES)));
  }
  const [dir, move] = useState(0);
  const positions = useRef(new Map<Place, number>());
  const scroll = useRef<HTMLElement>(null);
  const last = useRef<Place>(undefined);
  const flight = useRef<DOMRect>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const list = areasOf(words).sort((a, b) => Number(a === "good") - Number(b === "good"));
  const showing = words.filter((w) => w.area === area);

  const [results, showResults] = useState(false);

  function fromMap(to?: Place) {
    if (!area && to) return root.current?.querySelector('[data-visit="' + to + '"] canvas')?.getBoundingClientRect();
    if (area && !to) return root.current?.querySelector(".gp-title canvas")?.getBoundingClientRect();
  }
  function open(to?: Place, word?: Trait, direction = 0) {
    showResults(false);
    if (word && area === to && !results && picked.includes(word)) {
      root.current?.querySelector<HTMLButtonElement>('.gp-word[data-key="' + word.key + '"]')?.focus();
      return;
    }
    if (area && scroll.current && !results) positions.current.set(area, scroll.current.scrollTop);
    flight.current = fromMap(to);
    last.current = area;
    move(direction);
    if (word && !picked.includes(word)) toggle(word);
    if (!to) pick([]);
    setArea(to);
  }
  function turn(delta: number) {
    if (!area || list.length < 2) return;
    open(list[(list.indexOf(area) + list.length + delta) % list.length], undefined, delta);
  }
  function clear() {
    showResults(false);
    const selected = root.current?.querySelector<HTMLButtonElement>(".gp-word[aria-pressed=true]");
    if (results) root.current?.querySelector<HTMLButtonElement>(".gp-rail [aria-pressed=true]")?.focus();
    else (selected ?? scroll.current)?.focus({ preventScroll: true });
    pick([]);
  }
  const swipe = useSwipe(turn);
  useAtlasKeys(!!area, turn, () => {
    if (results) {
      showResults(false);
      root.current?.querySelector<HTMLButtonElement>(".gp-find")?.focus();
    } else if (picked.length) clear();
    else open();
  });

  useLayoutEffect(() => {
    const host = root.current!;
    if (area && scroll.current) {
      scroll.current.scrollTop = positions.current.get(area) ?? 0;
      if (!host.querySelector(".gp-rail :focus")) scroll.current.focus({ preventScroll: true });
    } else if (last.current) {
      host.querySelector<HTMLButtonElement>('[data-visit="' + last.current + '"]')?.focus({ preventScroll: true });
    }
    if (!area && !last.current) host.querySelector<HTMLButtonElement>(".gp-island,.gp-tonight")?.focus({ preventScroll: true });
    if (!last.current && arriveFromStage(host, area)) return;
    const from = flight.current ?? (!area && !last.current ? document.querySelector(".page:not([data-lies]) .game-cover img")?.getBoundingClientRect() : undefined);
    flight.current = undefined;
    const dest = host.querySelector(area ? ".gp-title canvas" : last.current ? '[data-visit="' + last.current + '"] canvas' : ".gp-anchor img");
    fly(from, dest);
  }, [area]);

  useLayoutEffect(() => {
    if (!recent || !scroll.current || scroll.current.closest("[inert]") || root.current?.querySelector(".gp-selected :focus")) return;
    const el = root.current?.querySelector<HTMLButtonElement>('.gp-word[data-key="' + recent.key + '"]');
    if (!el) return;
    const panel = scroll.current.getBoundingClientRect(),
      box = el.getBoundingClientRect();
    if (box.top < panel.top + 20 || box.bottom > panel.bottom - 22) scroll.current.scrollTop += box.top - panel.top - panel.height * 0.42;
    if (!root.current?.querySelector(".gp-word:focus")) el.focus({ preventScroll: true });
  }, [recent]);

  return (
    <div className="gp-view" ref={root} style={area ? ink(area) : undefined}>
      <GameHeader p={p} go={(w) => open(w.area, w)} />
      {!area ? (
        <Atlas p={p} open={open} />
      ) : (
        <>
          <Rail
            list={list}
            area={area}
            home={() => open()}
            go={(a, delta) => {
              if (a !== area || results) return open(a, undefined, Math.sign(delta));
              scroll.current?.scrollTo({ top: 0, behavior: reduce() ? "instant" : "smooth" });
            }}
          />
          {picked.length > 0 && <Selection results={results} show={showResults} game={p.game.id} words={picked} toggle={toggle} clear={clear} />}
          <div className="gp-reading" inert={results}>
            <div className="gp-title" aria-live="polite" aria-atomic="true">
              <Sprite name={area === "good" ? "How long" : showing[0]!.sign} key={area} play />
              <h2 id="gp-name">{areaName(area)}</h2>
              <span>{countOf(showing.length)}</span>
            </div>
            <section className="gp-scroll" ref={scroll} aria-labelledby="gp-name" tabIndex={-1} {...swipe}>
              <Spread key={area} words={showing} match={p.match} picked={picked} choose={toggle} dir={dir} />
            </section>
          </div>
        </>
      )}
    </div>
  );
}
function Atlas({ p, open }: { p: View; open: (a: Place) => void }) {
  const [focus, hover] = useState<Place>();
  const { words } = p;
  const items = areasOf(words).filter((a) => a !== "good");
  const good = words.filter((w) => w.area === "good");
  const tonight = good.filter((w) => w.key.startsWith("shape.sitting")).sort((a, b) => a.time - b.time);
  const points = items.map((_, i) => {
    const n = i % 2 ? Math.floor(items.length / 2) : Math.ceil(items.length / 2);
    const y = 50 + ((i >> 1) - (n - 1) / 2) * 31;
    const edge = (items.length < 3 ? 17 : 12) + Math.abs(y - 50) * 0.29;
    return { x: i % 2 ? 100 - edge : edge, y };
  });
  return (
    <section className="gp-map" data-count={items.length} aria-label={gameplay}>
      <svg className="gp-trails" viewBox="0 0 1000 640" preserveAspectRatio="none" aria-hidden="true">
        {points.map(({ x, y }, i) => (
          <path key={i} style={ink(items[i]!)} data-lit={focus === items[i]} d={`M500 320 Q${x * 6 + 200} ${y * 6.4} ${x * 10} ${y * 6.4}`} />
        ))}
      </svg>
      <div className="gp-anchor">{p.game.coverImageId ? <SmallCover imageId={p.game.coverImageId} alt={p.game.name} /> : <h2>{p.game.name}</h2>}</div>
      {items.map((a, i) => {
        const w = words.find((t) => t.area === a);
        if (!w) return null;
        return (
          <button
            key={a}
            style={{ ...ink(a), left: points[i]!.x + "%", top: points[i]!.y + "%", ...css({ "--i": i }) }}
            className="gp-island"
            data-visit={a}
            onMouseEnter={() => hover(a)}
            onMouseLeave={() => hover(undefined)}
            onFocus={() => hover(a)}
            onBlur={() => hover(undefined)}
            onClick={() => open(a)}
          >
            <Sprite name={w.sign} play={focus === a} />
            <b>
              {areaName(a)} <span>›</span>
            </b>
            <span>
              {w.text}
              <Mark word={w} match={p.match} />
            </span>
          </button>
        );
      })}
      {good.length > 0 && (
        <button
          className="gp-tonight"
          data-visit="good"
          onMouseEnter={() => hover("good")}
          onMouseLeave={() => hover(undefined)}
          onFocus={() => hover("good")}
          onBlur={() => hover(undefined)}
          onClick={() => open("good")}
        >
          <Sprite name="How long" play={focus === "good"} />
          <b>{evening} ›</b>
          <span>{tonight.length ? tonight.map((t) => t.text).join(" · ") : good[0]!.text}</span>
        </button>
      )}
    </section>
  );
}

function Rail({ list, area, home, go }: { list: Place[]; area: Place; home: () => void; go: (a: Place, delta: number) => void }) {
  return (
    <nav className="gp-rail" aria-label={gameplay}>
      <button className="gp-home" data-tab="map" onClick={home} aria-label={overview}>
        <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
          <path d="M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16" />
        </svg>
        <span>{overview}</span>
      </button>
      {list.map((a, i) => (
        <button key={a} data-tab={a} style={ink(a)} aria-label={areaName(a)} aria-pressed={a === area} onClick={() => go(a, i - list.indexOf(area))}>
          <svg aria-hidden="true" viewBox="0 0 24 24" className="icon">
            <path d={LOOK[a].sign} />
          </svg>
          <span>{areaName(a)}</span>
        </button>
      ))}
    </nav>
  );
}
