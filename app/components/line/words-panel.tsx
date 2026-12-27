import { type CSSProperties, type PointerEvent, useEffect, useLayoutEffect, useRef, useState } from "react";
import { type CatalogQuery, MOST_WORDS, withoutWord, withWord } from "../../../core/catalog/query.ts";
import { CHARTS } from "../../charts/address.ts";
import { LOOK, type Place, PLACES } from "../../word-planet/groups.ts";
import { type Land, LANDS, ROUND_OF_WORDS, type Word } from "../../word-planet/words.ts";
import { Icon } from "../icons";
import { askCatalog } from "./ask.ts";
import type { Change } from "./use-wish.ts";
import type { ChosenNow } from "./words-slot";
import "../../words-panel.css";
import * as say from "../../texts/lists.ts";
import * as lineSay from "../../texts/line.ts";
import { inDigits } from "../../../core/language.ts";

interface Props {
  query: CatalogQuery;
  chosen: ChosenNow[];
  onTry: (change: Partial<CatalogQuery> | null) => void;
  onChoose: (change: Change) => void;
}

const colorOf = (area: Place) => ({ "--area": LOOK[area].color }) as CSSProperties;
const landsOf = (area: Place): Land[] => LANDS.filter((land) => land.area === area);
const isIn = ({ from, to }: Land, { at }: Word) => at >= from && at < to;

/** How many games each word would leave, beside everything that is chosen. The last answer stands until the next one is there. */
function useCounts(query: CatalogQuery): number[] | null {
  const [counts, setCounts] = useState<number[] | null>(null);
  const asks = `${CHARTS.base}/words${CHARTS.write({ ...query, page: 1 }).slice(CHARTS.base.length)}`;
  useEffect(() => {
    let isLast = true;
    void askCatalog<number[]>(asks).then((next) => isLast && setCounts(next), () => {});
    return () => void (isLast = false);
  }, [asks]);
  return counts;
}

/**
 * All words of the planet of words, in its order: first the areas with their
 * groups, and behind a group its words. A word is there as long as it leaves
 * games. The panel stays open, so that somebody can choose several.
 */
export default function WordsPanel({ query, chosen, onTry, onChoose }: Props) {
  const [land, setLand] = useState<Land | null>(null);
  const counts = useCounts(query);
  const has = new Set(query.words);
  const panel = useRef<HTMLDivElement>(null);
  const from = useRef<{ land: Land; left: number; top: number } | null>(null);
  const own = ROUND_OF_WORDS.filter(({ slug }) => has.has(slug));
  const open = (next: Land | null) => {
    const list = next && !land ? panel.current?.querySelector(`[data-area="${next.area}"] ul`) : null;
    const box = list?.getBoundingClientRect();
    from.current = next && box ? { land: next, left: box.left, top: box.top } : null;
    onTry(null);
    setLand(next);
  };
  // The groups of the area travel to the left, where they stay beside their words.
  useLayoutEffect(() => {
    const [start, list] = [from.current, panel.current?.querySelector(".words-lands")];
    from.current = null;
    if (!land || !start || !list || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const { left, top } = list.getBoundingClientRect();
    list.animate([{ transform: `translate(${start.left - left}px, ${start.top - top}px)` }, { transform: "none" }], { duration: 300, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  }, [land, panel, from]);
  // A phone shows a row of groups, and the one that is open may lie outside of it.
  useLayoutEffect(() => {
    if (land) panel.current?.querySelector(".words-lands [aria-current]")?.scrollIntoView({ block: "nearest", inline: "center" });
  }, [land, panel]);
  const turn = ({ slug }: Word) => onChoose(({ words }) => ({ words: has.has(slug) ? withoutWord(words, slug) : withWord(words, slug) }));
  return (
    <div ref={panel} className="words-panel" data-open={land ? "" : undefined}>
      <div className="words-areas">
        {PLACES.map((area) => {
          const [first] = landsOf(area);
          const isOpen = land?.area === area;
          return (
            <section key={area} style={colorOf(area)} data-area={area} data-away={(land && !isOpen) || undefined}>
              <h2>
                <button type="button" aria-expanded={isOpen} onClick={() => open(isOpen ? null : (first ?? null))}>
                  <svg className="icon sign" viewBox="0 0 24 24" aria-hidden="true"><path d={LOOK[area].sign} /></svg>
                  <span>{LOOK[area].name}</span>
                </button>
              </h2>
              {!land && <Lands lands={landsOf(area)} own={own} open={null} onOpen={open} />}
              {/* On a phone they only say what is in there. Nobody could press so many small words, and all of it opens the area. */}
              {!land && <p aria-hidden="true">{landsOf(area).map(({ name }) => name).join(", ")}</p>}
            </section>
          );
        })}
      </div>
      {land && (
        <div className="words-open" style={colorOf(land.area)}>
          <div className="words-lands"><Lands lands={landsOf(land.area)} own={own} open={land} onOpen={open} /></div>
          <Words key={land.name} land={land} counts={counts} has={has} isFull={has.size >= MOST_WORDS} onTry={(word) => onTry(word && !has.has(word.slug) ? { words: withWord(query.words, word.slug) } : null)} onTurn={turn} />
        </div>
      )}
      <Chosen chosen={chosen} own={own} counts={counts} onChoose={onChoose} />
    </div>
  );
}

function Lands({ lands, own, open, onOpen }: { lands: Land[]; own: Word[]; open: Land | null; onOpen: (land: Land) => void }) {
  return (
    <ul>
      {lands.map((land) => (
        <li key={land.name}>
          <button type="button" aria-current={land === open || undefined} data-has={own.some((word) => isIn(land, word)) || undefined} onClick={() => onOpen(land)}>{land.name}</button>
        </li>
      ))}
    </ul>
  );
}

interface WordsProps {
  land: Land;
  counts: number[] | null;
  has: ReadonlySet<string>;
  isFull: boolean;
  onTry: (word: Word | null) => void;
  onTurn: (word: Word) => void;
}

/** The words of a group, each with the number of games that it would leave. */
function Words({ land, counts, has, isFull, onTry, onTurn }: WordsProps) {
  const isPointedAt = ({ pointerType }: PointerEvent) => pointerType === "mouse";
  // Which words are there is decided when the group opens and with each answer. Those that somebody has chosen never go.
  const words = ROUND_OF_WORDS.slice(land.from, land.to).filter((word) => counts === null || has.has(word.slug) || (counts[word.at] ?? 0) > 0);
  if (counts !== null && words.length === 0) return <p className="words-none">{lineSay.noneOfThese}</p>;
  return (
    <ul className="words-list" data-waits={counts === null || undefined}>
      {words.map((word) => (
        <li key={word.slug}>
          <button type="button" aria-pressed={has.has(word.slug)} disabled={isFull && !has.has(word.slug)} onClick={() => onTurn(word)}
            onPointerEnter={(event) => isPointedAt(event) && onTry(word)} onFocus={({ currentTarget }) => currentTarget.matches(":focus-visible") && onTry(word)}>
            {word.text}{" "}
            {!has.has(word.slug) && counts && <small>{inDigits(counts[word.at] ?? 0)}</small>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** What is chosen, always in the same place, and how many games have all of it. */
function Chosen({ chosen, own, counts, onChoose }: Pick<Props, "chosen" | "onChoose"> & { own: Word[]; counts: number[] | null }) {
  if (chosen.length === 0) return null;
  const areaOf = new Map(own.map(({ slug, area }) => [slug, area]));
  const [first] = own;
  // A game that has all of them has each of them.
  const left = first && counts ? (counts[first.at] ?? 0) : null;
  return (
    <div className="words-chosen">
      <ul aria-label={lineSay.chosen}>
        {chosen.map(({ slug, text }) => (
          <li key={slug ?? ""} style={colorOf(areaOf.get(slug ?? "") ?? "good")}>
            <button type="button" aria-label={say.without(text)} onClick={() => onChoose(slug === null ? { feel: null } : ({ words }) => ({ words: withoutWord(words, slug) }))}>
              {text}
              <Icon name="close" />
            </button>
          </li>
        ))}
      </ul>
      {left !== null && <output><b>{inDigits(left)}</b> {say.gamesLeft(left, false)}</output>}
    </div>
  );
}
