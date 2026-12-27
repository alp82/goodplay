import { type FormEvent, type ReactNode, type ToggleEvent, useRef, useState } from "react";
import { Link } from "react-router";
import type { FilterOption, FilterOptions } from "../../core/catalog/overview.ts";
import { AGES, ageText, type CatalogQuery, type Play, PLAY_MENU, PLAYS, type Side, type Sort, SORTS, withoutWord } from "../../core/catalog/query.ts";
import type { Address } from "../charts/address.ts";
import type { Feels } from "../charts/charts.server.ts";
import { noteHand } from "../wall/regrow.ts";
import { nameOf, yearsText } from "./chosen.ts";
import { Icon } from "./icons";

/** The largest platforms come first. Nobody looks for a console among two hundred names. */
const MAIN_PLATFORMS = 14;
/** Arrow keys walk through a closed list one entry at a time, so the page waits until they rest. */
const KEYS_REST = 700;

/** Shows a choice at once, or for the arrow keys when they rest. `show` hears whether a mouse or a finger made it. */
export function useChoices(show: (params: URLSearchParams, byHand: boolean) => void) {
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastKey = useRef(0);
  const read = (form: HTMLFormElement, byHand: boolean) => {
    clearTimeout(waiting.current);
    // On a phone what is chosen moves to the front of its row, and somebody has pushed that aside to get here.
    form.scrollTo({ left: 0 });
    show(new URLSearchParams(new FormData(form) as unknown as Record<string, string>), byHand);
  };
  return {
    pill: {
      onKeyDown: () => void (lastKey.current = performance.now()),
      onChange: (event: FormEvent<HTMLSelectElement>) => {
        const { form } = event.currentTarget;
        const byKey = performance.now() - lastKey.current < 100;
        clearTimeout(waiting.current);
        if (byKey) waiting.current = setTimeout(() => read(form!, false), KEYS_REST);
        else read(form!, true);
      },
    },
    onSubmit: (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      // The menu would lie on top of the games it found. The focus goes back to its button.
      event.currentTarget.querySelector<HTMLElement>(":popover-open")?.hidePopover();
      read(event.currentTarget, true);
    },
  };
}

/** In which order a list stands. It belongs to the list, and says nothing about which games there are. */
export function Order({ query, onOrder }: { query: CatalogQuery; onOrder: (sort: Sort) => void }) {
  const { pill } = useChoices((params, byHand) => {
    noteHand(byHand);
    onOrder(params.get("sort") as Sort);
  });
  return (
    <form className="filters">
      <Pill name="sort" label="Order" value={query.sort} usual={query.text ? "relevance" : "popular"} shown={SORTS[query.sort]} {...pill}>
        {Object.entries(SORTS).map(([sort, label]) => (sort !== "relevance" || query.text) && <option key={sort} value={sort}>{label}</option>)}
      </Pill>
    </form>
  );
}

interface PlayPillProps extends Pick<PillProps, "onChange" | "onKeyDown"> {
  chosen: Play | null;
}

export function PlayPill({ chosen, ...pill }: PlayPillProps) {
  const anyhow = "Alone or together";
  return (
    <Pill name="play" label="With whom" value={chosen} shown={chosen ? PLAYS[chosen][0] : anyhow} {...pill}>
      <option value="">{anyhow}</option>
      {Object.entries(PLAYS).map(([play, [name]]) => (play in PLAY_MENU || play === chosen) && <option key={play} value={play}>{name}</option>)}
    </Pill>
  );
}

export function AgePill({ chosen, ...pill }: Pick<PillProps, "onChange" | "onKeyDown"> & { chosen: number | null }) {
  const any = "Any age";
  return (
    <Pill name="age" label="Age" value={chosen === null ? null : String(chosen)} shown={chosen === null ? any : ageText(chosen)} {...pill}>
      <option value="">{any}</option>
      {[...new Set([...AGES, ...(chosen === null ? [] : [chosen])])].map((age) => <option key={age} value={age}>{ageText(age)}</option>)}
    </Pill>
  );
}

interface PlatformPillProps extends Pick<PillProps, "onChange" | "onKeyDown"> {
  platforms: FilterOption[];
  chosen: string | null;
  /** Says how many games each has. That only helps where all of them can be found. */
  counted?: boolean;
}

export function PlatformPill({ platforms, chosen, counted = false, ...pill }: PlatformPillProps) {
  const main = platforms.toSorted((a, b) => b.games - a.games).slice(0, MAIN_PLATFORMS);
  return (
    <Pill name="platform" label="Platform" value={chosen} shown={nameOf(platforms, chosen) || "Any platform"} {...pill}>
      <option value="">Any platform</option>
      <optgroup label="With the most games">
        <Options options={main} chosen={chosen} counted={counted} />
      </optgroup>
      <optgroup label="All others">
        <Options options={platforms.filter((option) => !main.includes(option))} chosen={chosen} counted={counted} />
      </optgroup>
    </Pill>
  );
}

/** Most people want one year, and type it once: as long as both fields say the same, the second follows the first. */
export function YearsPanel({ from, to }: Pick<CatalogQuery, "from" | "to">) {
  const years = yearsText(from, to);
  const last = useRef<HTMLInputElement>(null);
  const isOne = useRef(false);
  return (
    <Panel id="years" title={years ?? "Any year"} active={years !== null}>
      <p className="fields">
        <label htmlFor="from">From year</label>
        <input
          key={`from ${from}`}
          id="from"
          type="number"
          name="from"
          min={1950}
          max={2100}
          defaultValue={from ?? ""}
          placeholder="1950"
          onFocus={({ currentTarget }) => {
            isOne.current = currentTarget.value === last.current!.value;
          }}
          onInput={({ currentTarget }) => {
            if (isOne.current) last.current!.value = currentTarget.value;
          }}
        />
        <label htmlFor="to">To year</label>
        <input
          key={`to ${to}`}
          ref={last}
          id="to"
          type="number"
          name="to"
          min={1950}
          max={2100}
          defaultValue={to ?? ""}
          placeholder="Now"
          onClick={({ currentTarget }) => currentTarget.select()}
        />
      </p>
    </Panel>
  );
}

/** "80 points and up", and whose points when a side is picked. */
function scoreText(score: number, side: Side): string {
  return `${score} points and up${side === "both" ? "" : ` from ${side}`}`;
}

/** How many games each choice has. The chosen one goes without, because the page says how many it found. */
function Options({ options, chosen, counted = true }: { options: FilterOption[]; chosen: string | null; counted?: boolean }) {
  return options.map((option) => (
    <option key={option.slug} value={option.slug}>
      {option.slug === chosen || !counted ? option.name : `${option.name} (${option.games.toLocaleString("en")})`}
    </option>
  ));
}

interface PillProps {
  name: string;
  label: string;
  value: string | null;
  /** The words for that value, which make the pill as wide as they are. */
  shown: string;
  /** The value it has when nobody chose one. */
  usual?: string;
  onChange: (event: FormEvent<HTMLSelectElement>) => void;
  onKeyDown: () => void;
  children: ReactNode;
}

function Pill({ name, label, value, shown, usual = "", onChange, onKeyDown, children }: PillProps) {
  // The choice shows at once. When the page follows, or someone goes back, the URL decides again.
  const [chosen, setChosen] = useState<{ value: string; shown: string; from: string | null } | null>(null);
  if (chosen && chosen.from !== value) setChosen(null);
  const { value: current, shown: words } = chosen ?? { value, shown };
  return (
    <span className="pill" data-active={(current ?? "") !== usual || undefined} data-shown={words}>
      <label htmlFor={name} className="visually-hidden">
        {label}
      </label>
      <select
        id={name}
        name={name}
        value={current ?? ""}
        onKeyDown={onKeyDown}
        onChange={(event) => {
          const { value: next, selectedOptions } = event.currentTarget;
          setChosen({ value: next, shown: selectedOptions[0]!.text, from: value });
          onChange(event);
        }}
      >
        {/* An old or mistyped link can name something the list doesn't have. The page is filtered by it all the same. */}
        {value && value === shown && <option value={value}>{value}</option>}
        {children}
      </select>
      <Icon name="down" />
    </span>
  );
}

function Panel({ id, title, active, children }: { id: string; title: string; active: boolean; children: ReactNode }) {
  const place = ({ currentTarget }: ToggleEvent<HTMLDivElement>) => {
    const { left, top, bottom } = (currentTarget.previousElementSibling as Element).getBoundingClientRect();
    const below = innerHeight - bottom;
    // It opens to the side with more room.
    const up = top > below ? 1 : 0;
    currentTarget.style.cssText = `--left:${left}px;--top:${scrollY + (up ? top : bottom)}px;--up:${up};--room:${up ? top : below}px`;
  };
  return (
    <>
      <button id={id} type="button" className="pill" popoverTarget={`${id}-panel`} data-active={active || undefined}>
        {title}
        <Icon name="down" />
      </button>
      <div id={`${id}-panel`} popover="auto" className="panel" onBeforeToggle={place}>
        {children}
        <button type="submit" className="button">
          Show games
        </button>
      </div>
    </>
  );
}

/** "For two on one screen", and "Perhaps for two on one screen" where nobody knows. */
function playText(play: Play, perhaps: boolean): string {
  const [, text] = PLAYS[play];
  return perhaps ? `Perhaps ${text[0]!.toLowerCase()}${text.slice(1)}` : text;
}

interface Chosen {
  what: string;
  label: string;
  /** The slug of a word, when it is one of those that a game has to feel like. */
  word?: string;
  without: CatalogQuery;
}

/** What is filtered now, each with a way out. */
export function chosenFilters(query: CatalogQuery, options: FilterOptions, { words, feeling }: Feels): Chosen[] {
  const without = (change: Partial<CatalogQuery>): CatalogQuery => ({ ...query, page: 1, ...change });
  const years = yearsText(query.from, query.to);
  return [
    query.play && { what: "play", label: playText(query.play, query.perhaps), without: without({ play: null, perhaps: false }) },
    query.age !== null && { what: "age", label: ageText(query.age), without: without({ age: null }) },
    query.platform && { what: "platform", label: nameOf(options.platforms, query.platform), without: without({ platform: null }) },
    query.genre && { what: "genre", label: nameOf(options.genres, query.genre), without: without({ genre: null }) },
    query.theme && { what: "theme", label: nameOf(options.themes, query.theme), without: without({ theme: null }) },
    years && { what: "from", label: years, without: without({ from: null, to: null }) },
    query.score !== null && { what: "score", label: scoreText(query.score, query.side), without: without({ score: null }) },
    feeling && { what: "feel", label: feeling, without: without({ feel: null }) },
    ...words.map(({ slug, text }) => ({ what: "words", label: text, word: slug, without: without({ words: withoutWord(query.words, slug) }) })),
  ].filter((entry) => Boolean(entry)) as Chosen[];
}

export function WithoutFilters({ query, options, feels, address }: { query: CatalogQuery; options: FilterOptions; feels: Feels; address: Address }) {
  const chosen = chosenFilters(query, options, feels);
  if (chosen.length === 0) return null;
  return (
    <ul className="without">
      {chosen.map(({ label, without }) => (
        <li key={label}>
          <Link to={address.write(without)} className="pill">
            <Icon name="close" />
            <span className="visually-hidden">Without </span>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** A list can include games that lack one or both scores. */
export function listDescription(title: string, side: Side): string {
  return `${title}. Scores from ${side === "both" ? "critics and players" : side} where available.`;
}
