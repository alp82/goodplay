import { ComputerChoice } from "../../computer/choice";
import { choose as chooseComputer, useComputer } from "../../computer/store.ts";
import { lazy, type ReactNode, type Ref } from "react";
import { again } from "../again.ts";
import { Form } from "react-router";
import type { FilterOptions } from "../../../core/catalog/overview.ts";
import { type CatalogQuery, PLAYS, type Sort, SORTS } from "../../../core/catalog/query.ts";
import type { FoundPage } from "../../../core/find/index.ts";
import { type Address, CHARTS, ordersFor } from "../../charts/address.ts";
import type { Feels } from "../../charts/charts.server.ts";
import { nameOf, yearsText } from "../chosen.ts";
import { Icon } from "../icons";
import { Field } from "./field";
import { type Kind, Slot, usePanel } from "./slot";
import { chosenNow, WordsSlot } from "./words-slot";
import type { Change, Wish } from "./use-wish.ts";
import "../../line.css";
import * as say from "../../texts/line.ts";

const WithoutScripts = lazy(again(() => import("./without-scripts")));

const KINDS: [Kind, name: string][] = [["kind", say.kind], ["platform", say.platform], ["years", say.year], ["play", say.withWhom], ["age", say.age], ["score", say.score]];
/** Which of them a filter belongs to. */
export const kindOf = (what: string): Kind | null => ({ genre: "kind", theme: "kind", platform: "platform", from: "years", play: "play", age: "age", score: "score" } as const)[what] ?? null;

interface Props {
  ref?: Ref<HTMLElement>;
  /** What the page shows now. */
  found: Pick<FoundPage, "said" | "unsaid" | "without">;
  text: string;
  wish: Wish;
  options: FilterOptions;
  /** What the page knows of the words in the query. */
  feels: Feels;
  /** Where the line asks. */
  address: Address;
  /** Somebody points at a choice, or at none any more. */
  onTry?: (change: Partial<CatalogQuery> | null) => void;
  /** They have chosen it. */
  onChoose?: () => void;
  /** How many games are left, at its right end. */
  count?: ReactNode;
}

const nothing = () => {};

/** The one line on "All games" and in "Top games": what somebody looks for, in words or by choosing. It lies on the lower edge of the window. */
export function Line({ ref, found, text, wish, options, feels, address, onTry = nothing, onChoose = nothing, count }: Props) {
  const { query, ask } = wish;
  const { Panel, bring } = usePanel();
  const slots = slotsFor(query, found, options);
  const words = chosenNow(query, feels);
  const hasComputer = useComputer() !== null;
  const isAsked = hasComputer || text !== "" || words.length > 0 || slots.some(({ chosen }) => chosen);
  const choose = (change: Partial<CatalogQuery>, replaces: string | undefined) => {
    onChoose();
    ask(replaces === undefined ? change : { ...change, text: replaces });
  };
  return (
    <search className="line" aria-label={say.filterGames} ref={ref}>
      <Form action={address.base} onSubmit={(event) => event.preventDefault()}>
        <label htmlFor="search">
          <Icon name="filter" />
          <span className="visually-hidden">{say.filterGames}</span>
        </label>
        <Field text={text} wish={wish} />
        <div className="line-slots" onPointerEnter={bring} onFocus={bring}>
          <ComputerChoice />
          <WordsSlot query={query} chosen={words} isTooMuch={found.without?.what === "words"} onTry={onTry} onChoose={(change: Change) => {
            onChoose();
            ask(change);
          }} />
          {slots.map(({ kind, name, chosen, letGo, typed }) => (
            <Slot key={kind} {...{ kind, name, chosen }} isTooMuch={found.without !== null && kindOf(found.without.what) === kind} onLetGo={letGo && (() => choose(letGo, typed))} onOpen={bring} onClose={() => onTry(null)}>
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
          <button type="button" className="line-all" aria-label={say.letGoOfAll} onClick={() => {
            chooseComputer(null);
            choose({ text: "", genre: null, theme: null, platform: null, from: null, to: null, score: null, play: null, age: null, words: null, feel: null }, undefined);
          }}>
            <Icon name="close" />
          </button>
        )}
        {count}
        {query.words && <input type="hidden" name="words" value={query.words.join(" ")} />}
        {[...new URLSearchParams(query.feel ?? "")].map(([name, value]) => <input key={`${name} ${value}`} type="hidden" name={name} value={value} />)}
        {query.side !== "both" && <input type="hidden" name="side" value={query.side} />}
        <noscript>
          <WithoutScripts query={query} options={options} orders={address === CHARTS ? ordersFor({ text: "any" }) : (Object.entries(SORTS) as [Sort, string][])} />
        </noscript>
      </Form>
    </search>
  );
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
    age: query.age === null ? "" : say.ageIs(query.age),
    score: query.score === null ? "" : say.andUp(query.score),
  };
  const without: Record<Kind, Partial<CatalogQuery>> = { kind: { genre: null, theme: null }, platform: { platform: null }, years: { from: null, to: null }, play: { play: null }, age: { age: null }, score: { score: null } };
  return KINDS.map(([kind, name]) => {
    const typed = kind === "kind" || kind === "age" || kind === "score" ? undefined : unsaid[kind];
    const isChosen = Object.keys(without[kind]).some((filter) => query[filter as keyof CatalogQuery] !== null);
    return { kind, name, chosen: chosen[kind], letGo: chosen[kind] && (isChosen || typed !== undefined) ? without[kind] : null, typed };
  });
}
