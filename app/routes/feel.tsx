import { type CSSProperties, useCallback, useMemo, useRef } from "react";
import { Link, useNavigate, useNavigation } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import type { FeelResult } from "../../core/feel/index.ts";
import { coverAddress } from "../components/cover";
import { EmptySpot } from "../components/empty-spot";
import { Field } from "../components/feel/field";
import { Flow, noteTouch } from "../components/feel/flow";
import { Hand } from "../components/feel/hand";
import { Word } from "../components/feel/word";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { SizeRule } from "../components/size-rule";
import { biggestFirst, Wall } from "../components/wall";
import { sql } from "../database.server";
import { askByFeel, type FeelCard } from "../feel/cards.server.ts";
import { type Amount, EMPTY_MIX, isEmptyMix, type Labels, type Mix, mixPath, readMix, sentence, withoutGame, withoutWish, withWish } from "../feel/query.ts";
import { WORDS } from "../feel/words.ts";
import { coverSize } from "../wall/cover-size.ts";
import { fillWall } from "../wall/layout.ts";
import { noteHand } from "../wall/regrow.ts";
import type { Route } from "./+types/feel";
import "../feel.css";

export async function loader({ url }: Route.LoaderArgs) {
  const mix = readMix(url.searchParams);
  return { mix, ...(await askByFeel(sql, mix, url.searchParams)) };
}

const EXAMPLES: { says: string; mix: Mix }[] = [
  { says: "Loneliness and tension, on a ship", mix: { like: [], wishes: [{ key: "feel.loneliness", amount: "more" }, { key: "feel.tension", amount: "more" }, { key: "world.places.ship", amount: "more" }] } },
  { says: "A lot of calm, for ten minutes", mix: { like: [], wishes: [{ key: "feel.calm", amount: "lots" }, { key: "shape.sitting.m5_15", amount: "more" }] } },
  { says: "Glorious chaos, but no gore", mix: { like: [], wishes: [{ key: "feel.mayhem", amount: "lots" }, { key: "warnings.gore", amount: "never" }] } },
];

export default function Feel({ loaderData }: Route.ComponentProps) {
  const { mix: answered, cards, labels, like, searched } = loaderData;
  const navigation = useNavigation();
  const navigate = useNavigate();
  // The words answer at once. The wall follows when the search has.
  const next = navigation.location?.pathname === "/feel" ? navigation.location.search : null;
  const mix = useMemo(() => (next === null ? answered : readMix(new URLSearchParams(next))), [next, answered]);
  const latest = useRef(mix);
  latest.current = mix;
  const wall = useRef<HTMLDivElement>(null);

  const go = useCallback(
    (to: Mix, { replace = false } = {}) => {
      latest.current = to;
      noteHand(true);
      navigate(mixPath(to), { replace, preventScrollReset: true });
    },
    [navigate],
  );
  const turn = useCallback((key: string, amount: Amount) => go(withWish(latest.current, { key, amount }), { replace: true }), [go]);
  const drop = useCallback((key: string) => go(withoutWish(latest.current, key)), [go]);
  const backspace = () => {
    const last = latest.current.wishes.at(-1);
    if (last) go(withoutWish(latest.current, last.key));
    else if (latest.current.like.length > 0) go(withoutGame(latest.current, latest.current.like.at(-1)!));
  };
  /** What a card would bring stays bright. Plain DOM, because the wall itself doesn't change. */
  const pointed = useRef<FeelCard | null>(null);
  const point = useCallback((card: FeelCard | null) => {
    if (pointed.current === card) return;
    pointed.current = card;
    const has = new Set(card?.has);
    for (const brick of wall.current?.querySelectorAll<HTMLElement>(".brick[data-game]") ?? []) {
      const fits = card !== null && has.has(Number(brick.dataset.game)) === (card.amount === "more" || card.amount === "lots");
      brick.toggleAttribute("data-away", card !== null && !fits);
    }
  }, []);

  const empty = isEmptyMix(mix);
  const compared = mix.like.length > 0;
  const says = sentence(mix, like.map(({ name }) => name), labels);
  const games = useMemo(() => hang(loaderData.games, isEmptyMix(answered)), [loaderData.games, answered]);
  return (
    <main id="content" className="feel">
      <title>{`${says || "Find a game by feel"} - Goodplay`}</title>
      <meta name="description" content="Start with a game you love, a feeling or a word, and turn it until the right games hang on the wall." />
      <header className="mix" data-empty={empty || undefined}>
        <h1 className={empty ? "headline" : "visually-hidden"}>{empty ? "What do you feel like playing?" : says}</h1>
        <Flow className="sentence" says={says}>
          {mix.like.map((id, index) => {
            const game = like.find((one) => one.id === id);
            return (
              <li key={id} className="word start" data-amount="more">
                <span className="lead" data-flow={`${id} lead`} aria-hidden="true">
                  {index === 0 ? "Like" : "and"}
                </span>
                {game && (
                  <Link to={gamePath(game)} className="start-game" data-flow={id} data-scales="" data-stop="" style={{ "--letters": game.name.length } as CSSProperties}>
                    {game.coverImageId && <img src={coverAddress(game.coverImageId)} alt="" />}
                    <span>
                      <Name>{game.name}</Name>
                      {mix.wishes.length > 0 && index === mix.like.length - 1 && ","}
                    </span>
                  </Link>
                )}
                <span className="turner">
                  <button type="button" onClick={() => (noteTouch(true), go(withoutGame(latest.current, id)))} aria-label={`Take away: ${game?.name}`}>
                    <Icon name="close" />
                  </button>
                </span>
              </li>
            );
          })}
          {compared && mix.wishes.length > 0 && (
            <li className="but" data-flow="but" aria-hidden="true">
              but
            </li>
          )}
          {mix.wishes.map((wish, index) => (
            <Word key={wish.key} goesOn={index < mix.wishes.length - 1} wish={wish} compared={compared} labels={labels} onTurn={turn} onDrop={drop} />
          ))}
          <Field mix={mix} alone={empty} onChange={go} onBackspace={backspace} />
        </Flow>
        {empty ? (
          <p className="examples">
            <span>Or start here:</span>
            {EXAMPLES.map(({ says, mix: example }) => (
              <Link key={says} to={mixPath(example)} preventScrollReset data-stop="">
                {says}
              </Link>
            ))}
          </p>
        ) : (
          <p className="mix-hint">
            <span>The bigger the word, the more of it. Pull a word to change it.</span>
            <Link to={mixPath(EMPTY_MIX)} preventScrollReset data-stop="">
              <Icon name="again" />
              Start over
            </Link>
          </p>
        )}
      </header>
      <section aria-label="Games" aria-busy={navigation.state === "loading"} className="results feel-wall" ref={wall}>
        {games.length > 0 ? (
          <>
            <SizeRule games={games} />
            <Wall games={games} chosenBy={mixPath(answered)} first noteLines={3} note={(game) => noteFor(game, labels)} />
          </>
        ) : (
          <EmptySpot>
            <h2>Nobody here but a ghost</h2>
            <p>No game that we know this well has all of it. Make a word smaller, or take one away.</p>
          </EmptySpot>
        )}
        <p className="searched">
          {searched.toLocaleString("en")} games can be found by feel so far, the best known first. More join every hour.
        </p>
      </section>
      <Hand key={mixPath(answered)} cards={cards} compared={compared} labels={labels} onPlay={(wish) => go(withWish(latest.current, wish))} onPoint={point} />
    </main>
  );
}

/** Where nothing is asked for, the wall may end where it is full. */
function hang(games: FeelResult[], free: boolean): FeelResult[] {
  if (!free) return games;
  const all = biggestFirst(games);
  return fillWall(all.map(coverSize), { keep: 8, least: 19 }).map((index) => all[index]!);
}

/** Why it hangs here, in the words of the sentence. */
function noteFor({ reasons, lacks }: FeelResult, labels: Labels): string | null {
  const word = (address: string, label: string) => WORDS.get(address)?.text ?? labels[address] ?? label.toLowerCase();
  const has = reasons
    .filter(({ because }) => because !== "less")
    .map(({ address, label, score, because }) => (because === "more" && score !== null && score >= 9 && WORDS.get(address)?.byDegree ? `a lot of ${word(address, label)}` : word(address, label)));
  const text = has.join(", ");
  const but = lacks.length > 0 ? `${text ? ", but" : "Only"} little ${word(lacks[0]!.address, lacks[0]!.label)}` : "";
  const all = text + but;
  return all ? all[0]!.toUpperCase() + all.slice(1) : null;
}
