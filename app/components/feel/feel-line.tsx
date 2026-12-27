import { type ReactNode, type RefObject, useLayoutEffect, useRef } from "react";
import { Link } from "react-router";
import type { FilterOptions } from "../../../core/catalog/overview.ts";
import { type CatalogQuery, PLAYS, readCatalogQuery, type Side } from "../../../core/catalog/query.ts";
import { type Among, amongParams, isEmptyMix, mixPath, withWish } from "../../feel/query.ts";
import { ComputerChoice } from "../../computer/choice";
import { nameOf, yearsText } from "../chosen.ts";
import { Icon } from "../icons";
import { type Kind, Slot, usePanel } from "../line/slot";
import { AmongFilters } from "./among";
import { MOVE, wantsStillness } from "./flow";
import { Offer, type Offered } from "./offer";
import { staysHere } from "./press.ts";
import { type LikeGame, Sentence } from "./sentence";
import type { useChanges } from "./use-changes.ts";
import { useLineHigh } from "./use-line-high.ts";
import * as say from "../../texts/feel.ts";
import * as lists from "../../texts/line.ts";

interface Props {
  ref: RefObject<HTMLElement | null>;
  changes: ReturnType<typeof useChanges>;
  like: LikeGame[];
  says: string;
  side: Side;
  options: FilterOptions;
  /** The start page asks for less. */
  isStart: boolean;
  offered: Offered[];
  /** How many games are left, at its right end. */
  count: ReactNode;
  /** What comes up over the empty field. */
  begin: ReactNode;
}

/** The one line on the planet of words: what somebody looks for, as a sentence. It lies on the lower edge of the window. */
export function FeelLine({ ref, changes, like, says, side, options, isStart, offered, count, begin }: Props) {
  const { mix, latest, go } = changes;
  useLineHigh(ref);
  const pick = (among: Among) => go({ ...latest.current, among });
  const news = offered.filter(({ key }) => !mix.wishes.some((wish) => wish.key === key));
  const takeAll = () => go(news.reduce((sum, { key }) => withWish(sum, { key, amount: "more" }), latest.current), { names: Object.fromEntries(news.map(({ key, text }) => [key, text])) });
  useRoom(ref, news.map(({ key }) => key).join(), says);
  return (
    <search className="line feel-line" aria-label={say.howItShouldFeel} ref={ref}>
      <form onSubmit={(event) => event.preventDefault()}>
        <span className="line-sign">
          <Icon name="filter" />
        </span>
        <Sentence changes={changes} like={like} says={says} side={side} offer={news.length > 0 && <Offer words={news} onTake={takeAll} />} />
        <Slots among={mix.among} options={options} isStart={isStart && isEmptyMix(mix)} onPick={pick} />
        {!isEmptyMix(mix) && (
          <Link to={mixPath({ like: [], wishes: [], among: mix.among }, { side })} className="line-all" aria-label={say.startOver} data-stop="" onClick={(event) => {
            if (!staysHere(event)) return;
            event.preventDefault();
            go({ like: [], wishes: [], among: latest.current.among }, { focus: null });
          }}>
            <Icon name="close" />
          </Link>
        )}
        {count}
        {begin}
      </form>
      <noscript>
        <AmongFilters mix={mix} side={side} platforms={options.platforms} isStart={isStart} onChange={pick} />
      </noscript>
    </search>
  );
}

/**
 * The field moves aside for a word that comes from the planet, and back when it goes.
 * On its way back it only gets longer to the left. Moved as a whole it would reach past the edge of a phone, which then makes the page and the planet that much wider.
 */
function useRoom(line: RefObject<HTMLElement | null>, offered: string, says: string): void {
  const before = useRef<{ left: number; offered: string; says: string } | null>(null);
  useLayoutEffect(() => {
    const field = line.current!.querySelector<HTMLElement>(".field");
    if (!field) return;
    const { left } = field.getBoundingClientRect();
    const last = before.current;
    if (last && last.offered !== offered && last.says === says && last.left !== left && !wantsStillness()) field.animate({ [last.left > left ? "paddingLeft" : "translate"]: [`${last.left - left}px`, "0px"] }, MOVE);
    before.current = { left, offered, says };
  }, [line, offered, says]);
}

const SLOTS: [Kind, name: string, any: Partial<Among>][] = [["platform", lists.platform, { platform: null }], ["years", lists.year, { from: null, to: null }], ["play", lists.withWhom, { play: null }], ["age", lists.age, { age: null }]];

/** Which games may hang there at all, chosen as on "All games". On the start page with whom one plays only stands once it was said. */
function Slots({ among, options, isStart, onPick }: { among: Among; options: FilterOptions; isStart: boolean; onPick: (among: Among) => void }) {
  const { Panel, bring } = usePanel();
  const query: CatalogQuery = readCatalogQuery(new URLSearchParams(amongParams(among)));
  const chosen: Partial<Record<Kind, string>> = { platform: nameOf(options.platforms, among.platform), years: [among.upcoming && say.Upcoming, yearsText(among.from, among.to)].filter(Boolean).join(" "), play: among.play ? PLAYS[among.play][0] : "", age: among.age === null ? "" : lists.ageIs(among.age) };
  const change = (choice: Partial<Among>) => {
    const next = { ...among, ...choice };
    if ("from" in choice || "to" in choice) delete next.upcoming;
    onPick(next);
  };
  return (
    <div className="line-slots" onPointerEnter={bring} onFocus={bring}>
      <ComputerChoice />
      {SLOTS.filter(([kind]) => kind !== "play" || !isStart || among.play !== null).map(([kind, name, any]) => (
        <Slot key={kind} kind={kind} name={name} chosen={chosen[kind] ?? ""} isTooMuch={false} onLetGo={chosen[kind] ? () => change(any) : null} onOpen={bring}>
          {(close) => Panel && (
            <Panel kind={kind} query={query} options={options} onTry={() => {}} onChoose={(choice) => {
              change(choice);
              close();
            }} />
          )}
        </Slot>
      ))}
    </div>
  );
}
