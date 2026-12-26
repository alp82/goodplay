import { type Ref, useMemo } from "react";
import { Link, useRevalidator } from "react-router";
import { type Side } from "../../../core/catalog/query.ts";
import type { FeelResult } from "../../../core/feel/index.ts";
import { allowed, amongParams, ANY_GAME, isEmptyMix, type Labels, type Mix, mixPath, withoutGame, withoutWish, wishText } from "../../feel/query.ts";
import { WORDS } from "../../feel/words.ts";
import { biggestFirst, coverSize } from "../../wall/cover-size.ts";
import { columnsOf, fillWall } from "../../wall/layout.ts";
import { EmptySpot } from "../empty-spot";
import { Icon } from "../icons";
import { Wall } from "../wall";
import type { useVeil } from "../../word-planet/seen.ts";
import { staysHere } from "./press.ts";
import { Unveil } from "./veil";

interface Props {
  ref: Ref<HTMLDivElement>;
  /** The search that these games answer. */
  mix: Mix;
  games: FeelResult[];
  total: number;
  selection: string | undefined;
  searched: number;
  like: { id: number; name: string }[];
  labels: Labels;
  platforms: { slug: string; name: string }[];
  side: Side;
  /** With "Your taste" the browser asks for the wall itself: it is still on its way, or it didn't come. */
  own: "comes" | "failed" | null;
  isBusy: boolean;
  /** Where the others of the same games are. Null when there are no others. */
  more: string | null;
  onChange: (change: (mix: Mix) => Mix) => void;
  /** What hides the covers of words that give a story away. */
  veil: ReturnType<typeof useVeil>;
}

/** What a search by feel has found, as a wall. */
export function FoundGames({ ref, mix, games: found, total, selection, searched, like, labels, platforms, side, own, isBusy, more, onChange, veil }: Props) {
  const free = isEmptyMix(mix);
  const forBoth = useMemo(() => (free ? fullWall(found, "both") : found), [found, free]);
  const games = useMemo(
    () => (free && side !== "both" ? fullWall(found, side, columnsOf(forBoth.map((game) => coverSize(game, "both")), "desk")) : forBoth),
    [found, free, side, forBoth],
  );
  return (
    <section aria-label="Games" aria-busy={isBusy} className="results feel-wall" data-waits={own === "comes" || undefined} ref={ref}>
      <OwnWallMissing isMissing={own === "failed"} />
      {games.length > 0 ? (
        <Wall games={games} forBoth={forBoth} noteLines={3} note={(game) => noteFor(game, mix, labels, platforms)} isShut={veil ? ({ id }) => veil.isShut(id) : undefined} sign={veil ? ({ id }) => <Unveil isShut={veil.isShut(id)} onLift={() => veil.lift(id)} /> : undefined} />
      ) : (
        <NothingFits mix={mix} side={side} from={like} labels={labels} onChange={onChange} />
      )}
      {more && <p className="more"><Link to={more} className="button">More games<Icon name="next" /></Link></p>}
      {games.length > 0 && <p className="searched">{selection ?? howMany({ fit: free ? null : total, shown: games.length, searched })}</p>}
    </section>
  );
}

/** With hardly any that fit, the wall also has those that come closest, and nobody should take them for more. */
function howMany({ fit, shown, searched }: { fit: number | null; shown: number; searched: number }): string {
  const all = `${searched.toLocaleString("en")} games`;
  if (fit === null) return all;
  if (fit === 0) return `None of ${all} has all of it. These come closest.`;
  return `${fit.toLocaleString("en")} of ${all} ${fit === 1 ? "fits" : "fit"}.${fit < shown ? " The others come closest." : ""}`;
}

/** The wall for somebody didn't come, and the one for everybody hangs in its place. */
function OwnWallMissing({ isMissing }: { isMissing: boolean }) {
  const { revalidate } = useRevalidator();
  if (!isMissing) return null;
  return (
    <p className="taste-failed" role="alert">
      Your games didn’t arrive.{" "}
      <button type="button" className="link" onClick={() => void revalidate()}>
        Try again
      </button>
    </p>
  );
}

/** Where nothing is asked for, the wall ends where it is full. */
function fullWall(games: FeelResult[], side: Side, columns?: number): FeelResult[] {
  const all = biggestFirst(games, side);
  return fillWall(all.map((game) => coverSize(game, side)), { keep: 8, least: 19 }, { columns }).map((index) => all[index]!);
}

/** Everything that was asked for, each a press away from being gone. */
function NothingFits({ mix, side, from: games, labels, onChange }: { mix: Mix; side: Side; from: { id: number; name: string }[]; labels: Labels; onChange: (change: (mix: Mix) => Mix) => void }) {
  const asked = [
    ...games.map(({ id, name }) => ({ key: String(id), text: name, without: (to: Mix) => withoutGame(to, id) })),
    ...mix.wishes.map((wish) => ({ key: wish.key, text: wishText(wish, games.length > 0, labels), without: (to: Mix) => withoutWish(to, wish.key) })),
  ];
  return (
    <EmptySpot>
      <h2>Nobody here but a ghost</h2>
      <ul className="without">
        {asked.map(({ key, text, without }) => (
          <li key={key}>
            <button type="button" className="pill" onClick={() => onChange(without)} data-stop="">
              <Icon name="close" />
              <span className="visually-hidden">Without </span>
              {text}
            </button>
          </li>
        ))}
      </ul>
      {amongParams(mix.among).length > 0 && (
        <p>
          <Link
            to={mixPath({ ...mix, among: ANY_GAME }, { side })}
            className="button"
            onClick={(event) => {
              if (!staysHere(event)) return;
              event.preventDefault();
              onChange((to) => ({ ...to, among: ANY_GAME }));
            }}
            data-stop=""
          >
            Among all games
          </Link>
        </p>
      )}
    </EmptySpot>
  );
}

/** Why it hangs here, in the words of the sentence. What nobody could tell about it is said too. */
function noteFor({ reasons, lacks, unsure, outside, releaseYear }: FeelResult, { wishes, among }: Mix, labels: Labels, platforms: { slug: string; name: string }[]): string | null {
  const word = ({ address, label }: { address: string; label: string }) => WORDS.get(address)?.text ?? labels[address] ?? label.toLowerCase();
  const has = reasons
    .filter(({ because }) => because !== "less")
    .map((reason) => (reason.because === "more" && reason.score !== null && reason.score >= 9 && WORDS.get(reason.address)?.byDegree ? wishText({ key: reason.address, amount: "lots" }, false, labels) : word(reason)))
    .join(", ");
  const [lack] = lacks;
  const missing = [
    ...outside.map((filter) => (filter === "years" ? `from ${releaseYear}` : `not for ${platforms.find(({ slug }) => slug === among.platform)?.name ?? "it"}`)),
    ...(lack ? [wishText({ key: lack.address, amount: allowed(lack.address, "less") }, false, { [lack.address]: word(lack) })] : []),
  ].join(", ");
  const but = missing && (has && ", but ") + missing;
  const unwanted = unsure.find(({ address }) => wishes.some(({ key, amount }) => key === address && amount === "never"));
  const maybe = unwanted ? `${has || but ? ", " : ""}maybe ${word(unwanted)}` : "";
  const all = has + but + maybe;
  return all ? all[0]!.toUpperCase() + all.slice(1) : null;
}
