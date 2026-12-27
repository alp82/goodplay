import { Fragment, type PointerEvent, type ReactNode, useRef, useState } from "react";
import type { FilterOption, FilterOptions } from "../../../core/catalog/overview.ts";
import { AGES, ageText, type CatalogQuery, PLAY_MENU } from "../../../core/catalog/query.ts";
import { yearsText } from "../chosen.ts";
import { glideAside } from "./glide.ts";
import type { Kind } from "./slot";
import "../../line-panel.css";
import * as say from "../../texts/lists.ts";
import * as lineSay from "../../texts/line.ts";
import { inDigits } from "../../../core/language.ts";

type Change = Partial<CatalogQuery>;
interface Props {
  kind: Kind;
  query: CatalogQuery;
  options: FilterOptions;
  onTry: (change: Change | null) => void;
  onChoose: (change: Change) => void;
}

/** The largest platforms come first. Nobody looks for a console among two hundred names. */
const MAIN_PLATFORMS = 18;
const SCORES = [90, 80, 70];
const YEAR = { min: 1950, max: 2100 };
const DECADES = [1970, 1980, 1990, 2000, 2010, 2020];

glideAside();

export default function Panel(props: Props) {
  return KINDS[props.kind](props);
}

/** One choice. Whoever points at it sees on the planet what it would leave. */
function Choice({ change, isOn, games, children, onTry, onChoose }: Pick<Props, "onTry" | "onChoose"> & { change: Change; isOn: boolean; games?: number; children: ReactNode }) {
  // A panel that is just opening moves its choices past a mouse that rests.
  const isPointedAt = ({ pointerType, currentTarget }: PointerEvent) => pointerType === "mouse" && !currentTarget.closest(".line-panel")?.getAnimations().length;
  return (
    <button type="button" className="line-choice" aria-pressed={isOn}
      onPointerEnter={(event) => isPointedAt(event) && onTry(change)}
      onFocus={({ currentTarget }) => currentTarget.matches(":focus-visible") && onTry(change)}
      onClick={() => onChoose(change)}>
      {children}
      {games !== undefined && " "}
      {games !== undefined && <small>{inDigits(games)}</small>}
    </button>
  );
}

const KINDS: Record<Kind, (props: Props) => ReactNode> = {
  kind: ({ query, options, ...rest }) => (
    <>
      <Terms name="genre" title={lineSay.genre} list={options.genres} chosen={query.genre} {...rest} />
      <Terms name="theme" title={lineSay.theme} list={options.themes} chosen={query.theme} {...rest} />
      <label className="check">
        <input type="checkbox" defaultChecked={query.erotic} onChange={({ currentTarget }) => rest.onChoose({ erotic: currentTarget.checked })} /> {lineSay.includeErotic}
      </label>
    </>
  ),
  platform: ({ query, options: { platforms }, ...rest }) => {
    const main = platforms.toSorted((a, b) => b.games - a.games).slice(0, MAIN_PLATFORMS);
    return (
      <>
        <Terms name="platform" title={lineSay.mostGames} list={main} chosen={query.platform} {...rest} />
        <Terms name="platform" title={lineSay.allOthers} list={platforms.filter((option) => !main.includes(option))} chosen={query.platform} {...rest} />
      </>
    );
  },
  play: ({ query, options: { plays }, onTry, onChoose }) => (
    <div className="line-choices">
      {(Object.keys(PLAY_MENU) as (keyof typeof PLAY_MENU)[]).map((play) => (
        <Choice key={play} change={{ play: play === query.play ? null : play }} isOn={play === query.play} games={plays?.[play]} onTry={onTry} onChoose={onChoose}>
          {PLAY_MENU[play][0]}
        </Choice>
      ))}
    </div>
  ),
  age: ({ query, onTry, onChoose }) => (
    <div className="line-choices">
      {AGES.map((age) => (
        <Choice key={age} change={{ age: age === query.age ? null : age }} isOn={age === query.age} onTry={onTry} onChoose={onChoose}>
          {ageText(age)}
        </Choice>
      ))}
    </div>
  ),
  score: ({ query, onTry, onChoose }) => (
    <>
      <div className="line-choices">
        {SCORES.map((score) => (
          <Choice key={score} change={{ score: score === query.score ? null : score }} isOn={score === query.score} onTry={onTry} onChoose={onChoose}>
            {lineSay.andUp(score)}
          </Choice>
        ))}
      </div>
      <Numbers fields={[{ name: "score", label: lineSay.scoreAtLeast, min: 1, max: 100, value: query.score, placeholder: "80", note: "score-note" }]} onChoose={([score = null]) => onChoose({ score })} />
      <p id="score-note" className="hint">
        {lineSay.onlyScored(query.side)}
      </p>
    </>
  ),
  years: (props) => <Years {...props} />,
};

function Terms({ name, title, list, chosen, onTry, onChoose }: Pick<Props, "onTry" | "onChoose"> & { name: "genre" | "theme" | "platform"; title: string; list: FilterOption[]; chosen: string | null }) {
  return (
    <section>
      <h2>{title}</h2>
      <div className="line-choices">
        {list.map(({ slug, name: label, games }) => (
          <Choice key={slug} change={{ [name]: slug === chosen ? null : slug }} isOn={slug === chosen} games={games} onTry={onTry} onChoose={onChoose}>
            {label}
          </Choice>
        ))}
      </div>
    </section>
  );
}

interface NumberField {
  name: string;
  label: string;
  min: number;
  max: number;
  value: number | null;
  placeholder: string;
  /** What describes it. */
  note?: string;
}

/** For whoever knows the numbers. Enter sends them. Most people want one year, and type it once: as long as two fields say the same, the second follows the first. */
function Numbers({ fields, onChoose }: { fields: NumberField[]; onChoose: (values: (number | null)[]) => void }) {
  const inputs = useRef<(HTMLInputElement | null)[]>([]);
  const [typed, setTyped] = useState(() => fields.map(({ value }) => String(value ?? "")));
  // It lies in the form of the whole line, and a form can't lie in another one.
  const send = () => {
    if (inputs.current.every((input) => input === null || input.reportValidity())) onChoose(typed.map((value) => (value === "" ? null : Number(value))));
  };
  const write = (at: number, value: string) => setTyped(typed.map((before, index) => (index === at || (index > at && before === typed[at]) ? value : before)));
  return (
    <div className="line-numbers">
      {fields.map(({ name, label, value: _, note, ...field }, at) => (
        <Fragment key={name}>
          <label htmlFor={name}>{label}</label>
          <input {...field} ref={(input) => void (inputs.current[at] = input)} id={name} type="number" name={name} value={typed[at]} aria-describedby={note}
            onChange={({ currentTarget }) => write(at, currentTarget.value)} onClick={({ currentTarget }) => currentTarget.select()}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              send();
            }} />
        </Fragment>
      ))}
      <button type="button" className="line-choice" onClick={send}>{say.showGames}</button>
    </div>
  );
}

interface Span {
  from: number;
  to: number;
}

/** How many games came out each year. One press takes a year, and pulling takes several. */
function Years({ query, options: { years }, onTry, onChoose }: Props) {
  const [span, setSpan] = useState<[one: number, other: number] | null>(null);
  const [isPulled, setPulled] = useState(false);
  const [first, games] = [years?.first ?? DECADES[0]!, years?.games ?? []];
  const last = first + games.length - 1;
  const most = Math.max(...games, 1);
  const inOrder = ([one, other]: [number, number]): Span => ({ from: Math.min(one, other), to: Math.max(one, other) });
  const chosen: Span | null = span ? inOrder(span) : query.from ?? query.to ? { from: query.from ?? first, to: query.to ?? last } : null;
  const at = ({ currentTarget, clientX }: PointerEvent<HTMLElement>) => {
    const { left, width } = currentTarget.getBoundingClientRect();
    return Math.min(last, Math.max(first, first + Math.floor(((clientX - left) / width) * games.length)));
  };
  const point = (next: [number, number]) => {
    if (span?.[0] === next[0] && span[1] === next[1]) return;
    setSpan(next);
    onTry(inOrder(next));
  };
  return (
    <>
      <p className="line-years" aria-hidden="true">{chosen ? yearsText(chosen.from, chosen.to) : lineSay.anyYear}</p>
      {games.length > 0 && (
        <div className="line-bars" aria-hidden="true"
          onPointerDown={(event) => {
            event.currentTarget.setPointerCapture(event.pointerId);
            setPulled(true);
            point([at(event), at(event)]);
          }}
          onPointerMove={(event) => (isPulled && span ? point([span[0], at(event)]) : event.pointerType === "mouse" && point([at(event), at(event)]))}
          onPointerUp={() => {
            setPulled(false);
            if (span) onChoose(inOrder(span));
          }}
          onPointerCancel={() => setPulled(false)}
          onPointerLeave={() => {
            if (isPulled) return;
            setSpan(null);
            onTry(null);
          }}>
          {games.map((count, year) => (
            <i key={year} data-on={(chosen && first + year >= chosen.from && first + year <= chosen.to) || undefined} style={{ height: `${count === 0 ? 2 : 6 + (count / most) * 94}%` }} />
          ))}
        </div>
      )}
      <div className="line-choices">
        {DECADES.map((from) => {
          const isOn = query.from === from && query.to === from + 9;
          return (
            <Choice key={from} change={isOn ? { from: null, to: null } : { from, to: from + 9 }} isOn={isOn} onTry={onTry} onChoose={onChoose}>
              {lineSay.decade(from)}
            </Choice>
          );
        })}
      </div>
      <Numbers fields={[{ ...YEAR, name: "from", label: lineSay.fromYear, value: query.from, placeholder: "1950" }, { ...YEAR, name: "to", label: lineSay.toYear, value: query.to, placeholder: lineSay.now }]} onChoose={([from = null, to = null]) => onChoose({ from, to })} />
    </>
  );
}
