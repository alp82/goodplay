import { type FormEvent, type ReactNode, type ToggleEvent, useEffect, useRef, useState } from "react";
import { Form, Link, useNavigate } from "react-router";
import type { FilterOption, FilterOptions } from "../../core/catalog/overview.ts";
import { type CatalogQuery, catalogPath, type Play, PLAYS, readCatalogQuery, type Side, SORTS } from "../../core/catalog/query.ts";
import { GROWS_AT } from "../wall/cover-size.ts";
import { Icon } from "./icons";

/** The largest platforms come first. Nobody looks for a console among two hundred names. */
const MAIN_PLATFORMS = 14;
/** Arrow keys walk through a closed list one entry at a time, so the page waits until they rest. */
const KEYS_REST = 700;
/** Longer than the covers take to their new places, see `.brick` in the styles. */
const REARRANGED = 800;
/** The filter someone just used. On the way from the start page to the catalog the filters are replaced by new ones. */
let inUse: string | undefined;

/** Shows a choice at once, or for the arrow keys when they rest. `show` hears whether a mouse or a finger made it. */
export function useChoices(show: (params: URLSearchParams, byHand: boolean) => void) {
  const waiting = useRef<ReturnType<typeof setTimeout>>(undefined);
  const lastKey = useRef(0);
  const read = (form: HTMLFormElement, byHand: boolean) => {
    clearTimeout(waiting.current);
    // On a phone what is chosen moves to the front of its row, and somebody has pushed that aside to get here.
    for (const row of [form, form.closest(".seek-below")]) row?.scrollTo({ left: 0 });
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

/** Every filter as a pill that says what is chosen. A choice shows its games at once. */
export function Filters({ query, options, children }: { query: CatalogQuery; options: FilterOptions; children?: ReactNode }) {
  const navigate = useNavigate();
  const { pill, onSubmit } = useChoices((params, moving) => {
    const next = readCatalogQuery(params);
    const path = catalogPath(next.play === query.play ? next : { ...next, perhaps: false });
    // Covers that stay move to their new place, but not under someone's keys.
    const page = document.documentElement;
    page.toggleAttribute("data-rearranging", moving);
    inUse = document.activeElement?.id;
    void Promise.resolve(navigate(path, { viewTransition: moving, preventScrollReset: true })).then(() => {
      setTimeout(() => {
        page.removeAttribute("data-rearranging");
        inUse = undefined;
      }, REARRANGED);
    });
  });
  useEffect(() => {
    if (inUse && document.activeElement === document.body) document.getElementById(inUse)?.focus({ preventScroll: true });
  }, []);
  const more = [query.score !== null && scoreText(query.score, query.side), query.erotic && "With erotic games"].filter(Boolean).join(", ");
  return (
    <search className="filters">
      <Form action="/games" onSubmit={onSubmit}>
        {query.text && <input type="hidden" name="q" value={query.text} />}
        {query.side !== "both" && <input type="hidden" name="side" value={query.side} />}
        {query.perhaps && <input type="hidden" name="perhaps" value="1" />}
        {options.plays && <PlayPill chosen={query.play} games={options.plays} {...pill} />}
        <PlatformPill platforms={options.platforms} chosen={query.platform} counted {...pill} />
        <Pill name="genre" label="Genre" value={query.genre} shown={nameOf(options.genres, query.genre) || "Any genre"} {...pill}>
          <option value="">Any genre</option>
          <Options options={options.genres} chosen={query.genre} />
        </Pill>
        <Pill name="theme" label="Theme" value={query.theme} shown={nameOf(options.themes, query.theme) || "Any theme"} {...pill}>
          <option value="">Any theme</option>
          <Options options={options.themes} chosen={query.theme} />
        </Pill>
        <YearsPanel from={query.from} to={query.to} />
        <Panel id="more" title={more || "Any score"} active={more !== ""}>
          <p className="fields">
            <label htmlFor="score">Score at least</label>
            <input
              key={`score ${query.score}`}
              id="score"
              type="number"
              name="score"
              min={1}
              max={100}
              defaultValue={query.score ?? ""}
              placeholder={String(GROWS_AT[query.side][0])}
              aria-describedby="score-note"
            />
          </p>
          <p id="score-note" className="hint">
            Only games that {query.side === "both" ? "both critics and players" : query.side} have scored
          </p>
          <label className="check">
            <input key={`erotic ${query.erotic}`} type="checkbox" name="erotic" value="1" defaultChecked={query.erotic} /> Include erotic games
          </label>
        </Panel>
        <Pill name="sort" label="Order" value={query.sort} usual={query.text ? "relevance" : "popular"} shown={SORTS[query.sort]} {...pill}>
          {Object.entries(SORTS)
            .filter(([sort]) => sort !== "relevance" || query.text)
            .map(([sort, label]) => (
              <option key={sort} value={sort}>
                {label}
              </option>
            ))}
        </Pill>
        <noscript>
          <button type="submit" className="pill">
            Show games
          </button>
        </noscript>
        {children}
      </Form>
    </search>
  );
}

interface PlayPillProps extends Pick<PillProps, "onChange" | "onKeyDown"> {
  chosen: Play | null;
  /** How many games each choice has, where all of them can be found. */
  games?: Record<Play, number>;
}

export function PlayPill({ chosen, games, ...pill }: PlayPillProps) {
  const anyhow = "Alone or together";
  return (
    <Pill name="play" label="With whom" value={chosen} shown={chosen ? PLAYS[chosen][0] : anyhow} {...pill}>
      <option value="">{anyhow}</option>
      <Options
        options={Object.entries(PLAYS).map(([slug, [name]]) => ({ slug, name, games: games?.[slug as Play] ?? 0 }))}
        chosen={chosen}
        counted={games !== undefined}
      />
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

/** "1998", "1990 to 1999", "Since 1998" or "Until 1998", and null when any year will do. */
function yearsText(from: number | null, to: number | null): string | null {
  if (from === null) return to === null ? null : `Until ${to}`;
  if (to === null) return `Since ${from}`;
  return from === to ? `${from}` : `${from} to ${to}`;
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

const nameOf = (list: FilterOption[], slug: string | null) => list.find((option) => option.slug === slug)?.name ?? slug ?? "";

/** What is filtered now, each with a way out. */
export function chosenFilters(query: CatalogQuery, options: FilterOptions): { label: string; without: CatalogQuery }[] {
  const without = (change: Partial<CatalogQuery>): CatalogQuery => ({ ...query, page: 1, ...change });
  const years = yearsText(query.from, query.to);
  return [
    query.play && { label: playText(query.play, query.perhaps), without: without({ play: null, perhaps: false }) },
    query.platform && { label: nameOf(options.platforms, query.platform), without: without({ platform: null }) },
    query.genre && { label: nameOf(options.genres, query.genre), without: without({ genre: null }) },
    query.theme && { label: nameOf(options.themes, query.theme), without: without({ theme: null }) },
    years && { label: years, without: without({ from: null, to: null }) },
    query.score !== null && { label: scoreText(query.score, query.side), without: without({ score: null }) },
  ].filter((entry) => Boolean(entry)) as { label: string; without: CatalogQuery }[];
}

export function WithoutFilters({ query, options }: { query: CatalogQuery; options: FilterOptions }) {
  const chosen = chosenFilters(query, options);
  if (chosen.length === 0) return null;
  return (
    <ul className="without">
      {chosen.map(({ label, without }) => (
        <li key={label}>
          <Link to={catalogPath(without)} className="pill">
            <Icon name="close" />
            <span className="visually-hidden">Without </span>
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
