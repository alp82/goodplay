import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { countOf, overview, evening, small as smallText, close, credit } from "../texts/atlas.ts";
import type { OwnMatch } from "../taste/answers.server.ts";
import { LOOK, type Place } from "../word-planet/groups.ts";
import { addressOf } from "../components/arriving.ts";
import { SmallCover, coverAddress } from "../components/cover";
import { whatFeel, backToGame } from "../texts/fits.ts";
import type { Trait } from "../feel/atlas.server.ts";
import { Sprite, fly } from "./sign";
import { css, Taste, Mark, Note, useSwipe } from "./controls";
import "./inside.css";

const ink = (a: Place) => css({ "--tone": LOOK[a].color });
const areaName = (a: Place) => (a === "good" ? evening : LOOK[a].name);
const areasOf = (words: Trait[]) => [...new Set(words.map((w) => w.area))];
interface View {
  game: { name: string; coverImageId: string | null; scene: { imageId: string } | null };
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
  const art = scene ? document.querySelector<HTMLImageElement>(".page:not([data-lies]) .scene-picture img")?.currentSrc || addressOf(scene.imageId, "1080p") : game.coverImageId && coverAddress(game.coverImageId);
  return (
    <>
      {art && <img className="gp-scene" data-fallback={!scene || undefined} src={art} alt="" onError={() => setFailed(true)} />}
      <Explore {...p} />
      <a className="gp-credit" href="https://www.igdb.com/" target="_blank" rel="noreferrer">{credit}</a>
    </>
  );
}

function Explore(p: View) {
  const { words } = p;
  const first = words.find((w) => w.key === p.start);
  const [area, setArea] = useState(first?.area);
  const [picked, pick] = useState(first);
  const [dir, move] = useState(0);
  const positions = useRef(new Map<Place, number>());
  const scroll = useRef<HTMLElement>(null);
  const last = useRef<Place>(undefined);
  const flight = useRef<DOMRect>(undefined);
  const root = useRef<HTMLDivElement>(null);
  const list = areasOf(words).sort((a, b) => Number(a === "good") - Number(b === "good"));
  const showing = words.filter((w) => w.area === area);

  const back = area ? overview : backToGame;

  function open(to?: Place, word?: Trait, direction = 0) {
    if (word && picked === word) {
      root.current?.querySelector<HTMLButtonElement>(".gp-word[aria-pressed=true]")?.focus();
      return;
    }
    if (area && scroll.current) positions.current.set(area, scroll.current.scrollTop);
    if (!area && to) flight.current = root.current?.querySelector('[data-visit="' + to + '"] canvas')?.getBoundingClientRect();
    if (area && !to) flight.current = root.current?.querySelector(".gp-title canvas")?.getBoundingClientRect();
    last.current = area;
    move(direction);
    pick(word);
    setArea(to);
  }
  function turn(delta: number) {
    if (!area || list.length < 2) return;
    open(list[(list.indexOf(area) + list.length + delta) % list.length], undefined, delta);
  }
  function clear() {
    root.current?.querySelector<HTMLButtonElement>(".gp-word[aria-pressed=true]")?.focus({ preventScroll: true });
    pick(undefined);
  }
  const swipe = useSwipe(turn);
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.metaKey || e.ctrlKey || e.altKey || !area) return;
      if (e.key === "Escape") {
        e.preventDefault();
        if (picked) clear();
        else open();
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

  useLayoutEffect(() => {
    const host = root.current!;
    if (area && scroll.current) {
      scroll.current.scrollTop = positions.current.get(area) ?? 0;
      if (!host.querySelector(".gp-rail :focus")) scroll.current.focus({ preventScroll: true });
    } else if (last.current) {
      host.querySelector<HTMLButtonElement>('[data-visit="' + last.current + '"]')?.focus({ preventScroll: true });
    }
    if (!area && !last.current) host.querySelector<HTMLButtonElement>(".gp-island,.gp-tonight")?.focus({ preventScroll: true });
    const from = flight.current ?? (!area && !last.current ? document.querySelector(".page:not([data-lies]) .game-cover img")?.getBoundingClientRect() : undefined);
    flight.current = undefined;
    const dest = host.querySelector(area ? ".gp-title canvas" : last.current ? '[data-visit="' + last.current + '"] canvas' : ".gp-anchor img");
    fly(from, dest);
  }, [area]);

  useLayoutEffect(() => {
    if (!picked || !scroll.current) return;
    const el = root.current?.querySelector<HTMLButtonElement>(".gp-word[aria-pressed=true]");
    if (!el) return;
    const panel = scroll.current.getBoundingClientRect(),
      box = el.getBoundingClientRect();
    if (box.top < panel.top + 20 || box.bottom > panel.bottom - 22) scroll.current.scrollTop += box.top - panel.top - panel.height * 0.42;
    if (!root.current?.querySelector(".gp-word:focus")) el.focus({ preventScroll: true });
  }, [picked]);

  return (
    <div className="gp-view" ref={root} style={area ? ink(area) : undefined}>
      <header className="gp-head">
        <button onClick={() => (area ? open() : p.close())} aria-label={p.game.name + " · " + back} className="gp-back">
          <span aria-hidden="true">‹</span>
          {p.game.coverImageId && <SmallCover imageId={p.game.coverImageId} alt="" />}
          <strong>{p.game.name}</strong>
        </button>
        <Taste match={p.match} words={words} go={(w) => open(w.area, w)} />
        <button className="gp-close" aria-label={close} onClick={p.close}>
          ×
        </button>
      </header>
      {!area ? (
        <Atlas p={p} open={open} />
      ) : (
        <>
          <div className="gp-title" aria-live="polite" aria-atomic="true">
            <Sprite name={area === "good" ? "How long" : showing[0]!.sign} key={area} play />
            <h2 id="gp-name">{areaName(area)}</h2>
            <span>{countOf(showing.length)}</span>
          </div>
          <section className="gp-scroll" ref={scroll} aria-labelledby="gp-name" tabIndex={-1} {...swipe}>
            <Spread key={area} words={showing} match={p.match} picked={picked} choose={(w) => pick(picked?.key === w.key ? undefined : w)} dir={dir} />
          </section>
          {picked && <Note word={picked} match={p.match} clear={clear} />}
          <Rail
            list={list}
            area={area}
            home={() => open()}
            go={(a, delta) => {
              if (a !== area) return open(a, undefined, Math.sign(delta));
              pick(undefined);
              scroll.current?.scrollTo({ top: 0, behavior: reduce() ? "instant" : "smooth" });
            }}
          />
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
    <section className="gp-map" data-count={items.length} aria-label={whatFeel}>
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

type Reading = { match: View["match"]; picked?: Trait; choose: (word: Trait) => void };
function Spread({ words, dir, ...reading }: Reading & { words: Trait[]; dir: number }) {
  const [width, size] = useState(innerWidth);
  useEffect(() => {
    const resize = () => size(innerWidth);
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  const groups = Object.values(Object.groupBy(words, (w) => w.group)).filter((g): g is Trait[] => g !== undefined);
  if (words[0]?.area === "good") {
    const order = ["shape.sitting", "shape.length", "shape.saving", "good_for", "together.group", "asks.language", "asks.works_without"];
    const priority = (group: Trait[]) => {
      const i = order.findIndex((k) => group[0]!.key.startsWith(k));
      return i === -1 ? order.length : i;
    };
    groups.sort((a, b) => priority(a) - priority(b));
  }
  const n = words.length <= 6 ? 1 : Math.min(groups.length, width >= 1170 && groups.length >= 5 ? 3 : width >= 800 ? 2 : 1);
  // Keep the text in reading order, splitting only between illustrations.
  const columns: Trait[][][] = Array.from({ length: n }, () => []);
  const lengths = groups.map((g) => 2.8 + g.reduce((sum, w) => sum + w.text.length + 5, 0) / 25);
  let at = 0;
  for (let col = 0; col < n; col++) {
    const ideal = lengths.slice(at).reduce((a, b) => a + b, 0) / (n - col);
    let used = 0;
    while (at < groups.length - (n - col - 1)) {
      if (used && col < n - 1 && used + lengths[at]! / 2 > ideal) break;
      used += lengths[at]!;
      columns[col]!.push(groups[at++]!);
    }
  }
  return (
    <div className="gp-spread" data-brief={words.length <= 6 || undefined} data-columns={n} style={css({ "--dir": dir })}>
      {columns.map((column, i) => (
        <div className="gp-column" key={i}>
          {column.map((g, j) => (
            <Chapter key={g[0]!.group} index={i + j} words={g.toSorted((a, b) => a.time - b.time)} {...reading} />
          ))}
        </div>
      ))}
    </div>
  );
}

function Chapter({ words, match, choose, picked, index }: Reading & { words: Trait[]; index: number }) {
  const [lit, light] = useState(false);
  const first = words[0]!;
  const main = words.filter((w) => w.strong);
  const minor = words.filter((w) => !w.strong);
  const active = words.some((w) => w.key === picked?.key);
  function line(entries: Trait[], small: boolean) {
    if (!entries.length) return null;
    return (
      <p className={small ? "gp-minor" : "gp-major"}>
        {small && <i>{smallText}</i>}
        {entries.map((w) => (
          <button type="button" className="gp-word" key={w.key} data-key={w.key} aria-pressed={picked?.key === w.key} aria-describedby={picked?.key === w.key ? "atlas-detail" : undefined} onClick={() => choose(w)}>
            {w.text}
            <Mark word={w} match={match} />
          </button>
        ))}
      </p>
    );
  }
  return (
    <section
      className="gp-chapter"
      data-lit={lit || active}
      style={css({ "--i": index })}
      onMouseEnter={() => light(true)}
      onMouseLeave={() => light(false)}
      onFocus={() => light(true)}
      onBlur={() => light(false)}
    >
      <div className="gp-stop">
        <svg viewBox="0 0 52 100" preserveAspectRatio="none" aria-hidden="true">
          <path d="M26 0 C 0 23, 52 77, 26 100" />
        </svg>
        <Sprite name={first.sign} play={lit || active} />
      </div>
      <div>
        <h3>{first.group}</h3>
        {line(main, false)}
        {line(minor, true)}
      </div>
    </section>
  );
}

function Rail({ list, area, home, go }: { list: Place[]; area: Place; home: () => void; go: (a: Place, delta: number) => void }) {
  return (
    <nav className="gp-rail" aria-label={whatFeel}>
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
