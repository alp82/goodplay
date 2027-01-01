import { useState, useEffect } from "react";
import type { Trait } from "../feel/atlas.server.ts";
import type { OwnMatch } from "../taste/answers.server.ts";
import { small as smallText } from "../texts/atlas.ts";
import { css, Mark } from "./controls";
import { Sprite } from "./sign";

// On a tall screen, two wider columns read better than three narrow ones.
const breadth = () => (innerHeight > innerWidth * 0.88 ? Math.min(1169, innerWidth) : innerWidth);

type Reading = { match: OwnMatch | null | undefined; picked: Trait[]; choose: (word: Trait) => void };
export function Spread({ words, dir, ...reading }: Reading & { words: Trait[]; dir: number }) {
  const [width, size] = useState(breadth);
  useEffect(() => {
    const resize = () => size(breadth());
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
  const active = words.some((w) => picked.includes(w));
  function line(entries: Trait[], small: boolean) {
    if (!entries.length) return null;
    return (
      <p className={small ? "gp-minor" : "gp-major"}>
        {small && <i>{smallText}</i>}
        {entries.map((w) => (
          <button
            type="button"
            className="gp-word"
            key={w.key}
            data-key={w.key}
            aria-pressed={picked.includes(w)}
            aria-describedby={picked.includes(w) ? "atlas-detail" : undefined}
            onClick={() => choose(w)}
          >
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
