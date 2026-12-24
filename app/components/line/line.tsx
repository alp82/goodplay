import { type FocusEvent, lazy, type PointerEvent, type ReactNode, type Ref, type ToggleEvent, useCallback, useState } from "react";
import { Form } from "react-router";
import type { FilterOptions } from "../../../core/catalog/overview.ts";
import { type CatalogQuery, PLAYS } from "../../../core/catalog/query.ts";
import type { FoundPage } from "../../../core/find/index.ts";
import { nameOf, yearsText } from "../chosen.ts";
import { Icon } from "../icons";
import { Field } from "./field";
import type PanelType from "./panels";
import type { Wish } from "./use-wish.ts";
import "../../line.css";

const WithoutScripts = lazy(() => import("./without-scripts"));

export type Kind = "kind" | "platform" | "years" | "play" | "score";
const KINDS: [Kind, name: string][] = [["kind", "Kind"], ["platform", "Platform"], ["years", "Year"], ["play", "With whom"], ["score", "Score"]];
/** Which of them a filter belongs to. */
export const kindOf = (what: string): Kind | null => ({ genre: "kind", theme: "kind", platform: "platform", from: "years", play: "play", score: "score" } as const)[what] ?? null;

interface Props {
  ref: Ref<HTMLElement>;
  /** What the page shows now. */
  found: Pick<FoundPage, "said" | "unsaid" | "without">;
  text: string;
  wish: Wish;
  options: FilterOptions;
  /** Somebody points at a choice, or at none any more. */
  onTry: (change: Partial<CatalogQuery> | null) => void;
  /** They have chosen it. */
  onChoose: () => void;
}

/** The one line on "All games": what somebody looks for, in words or by choosing. It lies on the lower edge of the planet, and stays above the list when that comes up. */
export function Line({ ref, found, text, wish, options, onTry, onChoose }: Props) {
  const { query, ask } = wish;
  const { Panel, bring } = usePanel();
  const slots = slotsFor(query, found, options);
  const isAsked = text !== "" || slots.some(({ chosen }) => chosen);
  const choose = (change: Partial<CatalogQuery>, replaces: string | undefined) => {
    onChoose();
    ask(replaces === undefined ? change : { ...change, text: replaces });
  };
  return (
    <search className="line" ref={ref}>
      <Form action="/games" onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="search">
          <Icon name="search" />
          <span className="visually-hidden">Search for a game</span>
        </label>
        <Field text={text} wish={wish} />
        <div className="line-slots" onPointerEnter={bring} onFocus={bring}>
          {slots.map(({ kind, name, chosen, letGo, typed }) => (
            <Slot key={kind} {...{ kind, name, chosen }} isTooMuch={found.without !== null && kindOf(found.without.what) === kind} onLetGo={letGo && (() => choose(letGo, typed))} onClose={() => onTry(null)}>
              {(close) => Panel && (
                <Panel kind={kind} query={query} options={options} onTry={(change) => onTry(change && { ...change, ...(typed !== undefined && { text: typed }) })} onChoose={(change) => {
                  choose(change, typed);
                  close();
                }} />
              )}
            </Slot>
          ))}
        </div>
        {isAsked && (
          <button type="button" className="line-all" aria-label="Let go of everything" onClick={() => choose({ text: "", genre: null, theme: null, platform: null, from: null, to: null, score: null, play: null }, undefined)}>
            <Icon name="close" />
          </button>
        )}
        {query.side !== "both" && <input type="hidden" name="side" value={query.side} />}
        <noscript>
          <WithoutScripts query={query} options={options} />
        </noscript>
      </Form>
    </search>
  );
}

/** What the panels hold comes when somebody goes near them. */
function usePanel() {
  const [Panel, setPanel] = useState<typeof PanelType | null>(null);
  const bring = useCallback(() => void import("./panels").then((module) => setPanel(() => module.default), () => {}), []);
  return { Panel, bring };
}

interface Slotted {
  kind: Kind;
  name: string;
  /** What was chosen or typed, in words. */
  chosen: string;
  /** What lets go of it. Null when nobody can tell which words say it. */
  letGo: Partial<CatalogQuery> | null;
  /** The text without the words that say the same. */
  typed: string | undefined;
}

function slotsFor(query: CatalogQuery, { said, unsaid }: Props["found"], options: FilterOptions): Slotted[] {
  const play = query.play ?? said?.play ?? null;
  const [from, to] = query.from ?? query.to ? [query.from, query.to] : [said?.from ?? null, said?.to ?? null];
  const chosen: Record<Kind, string> = {
    kind: [query.genre && nameOf(options.genres, query.genre), query.theme && nameOf(options.themes, query.theme)].filter(Boolean).join(", "),
    platform: nameOf(options.platforms, query.platform ?? said?.platform ?? null),
    years: yearsText(from, to) ?? "",
    play: play ? PLAYS[play][0] : "",
    score: query.score === null ? "" : `${query.score} and up`,
  };
  const without: Record<Kind, Partial<CatalogQuery>> = { kind: { genre: null, theme: null }, platform: { platform: null }, years: { from: null, to: null }, play: { play: null }, score: { score: null } };
  return KINDS.map(([kind, name]) => {
    const typed = kind === "kind" || kind === "score" ? undefined : unsaid[kind];
    const isChosen = Object.keys(without[kind]).some((filter) => query[filter as keyof CatalogQuery] !== null);
    return { kind, name, chosen: chosen[kind], letGo: chosen[kind] && (isChosen || typed !== undefined) ? without[kind] : null, typed };
  });
}

interface SlotProps extends Pick<Slotted, "kind" | "name" | "chosen"> {
  /** Without it there would be games. */
  isTooMuch: boolean;
  onLetGo: (() => void) | null;
  onClose: () => void;
  children: (close: () => void) => ReactNode;
}

/** One word of the line. It opens a panel, and says afterwards what was chosen there. */
function Slot({ kind, name, chosen, isTooMuch, onLetGo, onClose, children }: SlotProps) {
  const [isOpen, setOpen] = useState(false);
  const id = `line-${kind}`;
  const place = ({ currentTarget, newState }: ToggleEvent<HTMLElement>) => {
    if (newState !== "open") return;
    const line = currentTarget.closest(".line");
    if (!line) return;
    const { right, top, bottom } = line.getBoundingClientRect();
    const below = innerHeight - bottom;
    // It opens to the side with more room.
    const up = top > below ? 1 : 0;
    currentTarget.style.cssText = `--right:${document.documentElement.clientWidth - right}px;--top:${scrollY + (up ? top : bottom)}px;--up:${up};--room:${up ? top : below}px`;
  };
  /** A row that is pushed aside on a phone leaves what Tab reaches half out of sight. */
  const show = ({ currentTarget }: FocusEvent<HTMLElement>) => currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
  return (
    <span className="line-slot" data-on={chosen ? "" : undefined} data-gone={isTooMuch || undefined}>
      <button type="button" popoverTarget={id} aria-expanded={isOpen} onFocus={show} aria-label={chosen ? `${name}: ${chosen}` : name}>
        {chosen || name}
      </button>
      <section id={id} popover="auto" className="line-panel" data-kind={kind} aria-label={name} onBeforeToggle={place} onToggle={({ newState }) => {
        setOpen(newState === "open");
        if (newState !== "open") onClose();
      }} onPointerLeave={({ pointerType }: PointerEvent) => pointerType === "mouse" && onClose()}>
        {isOpen && children(() => document.getElementById(id)?.hidePopover())}
      </section>
      {onLetGo && (
        <button type="button" className="line-close" aria-label={`Without ${chosen}`} onClick={onLetGo}>
          <Icon name="close" />
        </button>
      )}
    </span>
  );
}
