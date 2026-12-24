import type { CSSProperties, RefObject } from "react";
import { Link } from "react-router";
import type { FilterOptions } from "../../../core/catalog/overview.ts";
import { type CatalogQuery, PLAYS, readCatalogQuery, type Side } from "../../../core/catalog/query.ts";
import { type Among, amongParams, isEmptyMix, mixPath, withWish } from "../../feel/query.ts";
import { nameOf, yearsText } from "../chosen.ts";
import { Icon } from "../icons";
import { type Kind, Slot, usePanel } from "../line/slot";
import { AmongFilters } from "./among";
import { staysHere } from "./press.ts";
import { type LikeGame, Sentence } from "./sentence";
import type { useChanges } from "./use-changes.ts";
import { useLineHigh } from "./use-line-high.ts";

/** A word that somebody has open on the planet. */
export interface Offered {
  key: string;
  text: string;
  color: string;
}

interface Props {
  ref: RefObject<HTMLElement | null>;
  changes: ReturnType<typeof useChanges>;
  like: LikeGame[];
  says: string;
  side: Side;
  options: FilterOptions;
  offered: Offered[];
}

/** The one line on "Find by feel": what somebody looks for, as a sentence. It lies on the lower edge of the planet, and stays above the list when that comes up. */
export function FeelLine({ ref, changes, like, says, side, options, offered }: Props) {
  const { mix, latest, go } = changes;
  useLineHigh(ref);
  const pick = (among: Among) => go({ ...latest.current, among });
  const news = offered.filter(({ key }) => !mix.wishes.some((wish) => wish.key === key));
  const takeAll = () => go(news.reduce((sum, { key }) => withWish(sum, { key, amount: "more" }), latest.current), { names: Object.fromEntries(news.map(({ key, text }) => [key, text])) });
  return (
    <search className="line feel-line" ref={ref}>
      <form onSubmit={(event) => event.preventDefault()}>
        <span className="line-sign">
          <Icon name="search" />
        </span>
        <Sentence changes={changes} like={like} says={says} side={side}>
          {news.map(({ key, text, color }) => (
            <li key={key} className="line-word line-offered" data-flow={key} style={{ "--area": color } as CSSProperties}>
              <button type="button" className="line-grip" aria-label={`Add ${news.map((word) => word.text).join(" and ")}`} onClick={takeAll} data-stop="">
                <Icon name="plus" />
                <span className="line-own">{text}</span>
              </button>
            </li>
          ))}
        </Sentence>
        <Slots among={mix.among} options={options} onPick={pick} />
        {!isEmptyMix(mix) && (
          <Link to={mixPath({ like: [], wishes: [], among: mix.among }, { side })} className="line-all" aria-label="Start over" data-stop="" onClick={(event) => {
            if (!staysHere(event)) return;
            event.preventDefault();
            go({ like: [], wishes: [], among: latest.current.among }, { focus: null });
          }}>
            <Icon name="close" />
          </Link>
        )}
      </form>
      <noscript>
        <AmongFilters mix={mix} side={side} platforms={options.platforms} onChange={pick} />
      </noscript>
    </search>
  );
}

const SLOTS: [Kind, name: string, any: Partial<Among>][] = [["platform", "Platform", { platform: null }], ["years", "Year", { from: null, to: null }], ["play", "With whom", { play: null }]];

/** Which games may hang there at all, chosen as on "All games". */
function Slots({ among, options, onPick }: { among: Among; options: FilterOptions; onPick: (among: Among) => void }) {
  const { Panel, bring } = usePanel();
  const query: CatalogQuery = readCatalogQuery(new URLSearchParams(amongParams(among)));
  const chosen: Partial<Record<Kind, string>> = { platform: nameOf(options.platforms, among.platform), years: yearsText(among.from, among.to) ?? "", play: among.play ? PLAYS[among.play][0] : "" };
  const change = ({ play = among.play, platform = among.platform, from = among.from, to = among.to }: Partial<Among>) => onPick({ play, platform, from, to });
  return (
    <div className="line-slots" onPointerEnter={bring} onFocus={bring}>
      {SLOTS.map(([kind, name, any]) => (
        <Slot key={kind} kind={kind} name={name} chosen={chosen[kind] ?? ""} isTooMuch={false} onLetGo={chosen[kind] ? () => change(any) : null}>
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
