import { hasSecret } from "../../core/config.ts";
import { gameVideos } from "../../core/youtube/index.ts";
import { OnYourComputer } from "../computer/lazy-on-game";
import { sharedGame } from "../share/address.server.ts";
import { lazy, Suspense, type CSSProperties, type RefObject, useEffect, useMemo, useRef, useState } from "react";
import { data, Link, redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { type FoldedGame, type GamePage, getGame, type Named, type SourceScore } from "../../core/catalog/game.ts";
import { gameIdFromPath, gamePath } from "../../core/catalog/names.ts";
import { forReader, type Language } from "../../core/catalog/reader.ts";
import { readSide, type Side, SIDES, withSide } from "../../core/catalog/query.ts";
import type { GameCard } from "../../core/catalog/search.ts";
import { GAME_TYPE } from "../../core/igdb/terms.ts";
import { missingScoreText, wholeScore } from "../../core/scoring/words.ts";
import { entryOf, SOURCES } from "../../core/sources.ts";
import { RECENT_DAYS } from "../../core/steam/extras.ts";
import { WayBack, WayRound } from "../back/way";
import { Cover, coverArt } from "../components/cover";
import { again } from "../components/again.ts";
import { Awards } from "../components/awards";
import { Critics } from "../components/critics";
import { OwnFeel } from "../components/feel/own-feel";
import { GameHead } from "../components/game-head";
import { HowToPlay } from "../components/how-to-play";
import { Icon } from "../components/icons";
import { Name } from "../components/name";
import { Pixels } from "../components/pixels";
import { Scene } from "../components/scene";
import { MadeUp, Score } from "../components/score";
import { SideSwitch, useSide } from "../components/side";
import { Strip } from "../components/strip";
import { OwnTake, useOwnMatch } from "../components/taste/own-take";
import { Wall } from "../components/wall";
import { sql } from "../database.server";
import { planet } from "../planet.server";
import { Piece } from "../planet/piece";
import { type Alike, alike } from "../feel/alike.server.ts";
import { ownAreas } from "../feel/own-areas.server.ts";
import { EMPTY_MIX, mixPath } from "../feel/query.ts";
import { withItsNumber } from "../wall/caption.ts";
import { coverSize } from "../wall/cover-size.ts";
import { columnsOf, fillWall } from "../wall/layout.ts";
import { longestPiece, room } from "../wall/letters.ts";
import { germanTextOf } from "../../core/steam/store.ts";
import { LANGUAGE } from "../../core/language.ts";
import { traitName } from "../feel/names.server.ts";
import { langOf, summaryOf } from "../components/summary.ts";
import { inOwnTitles } from "../titles.server.ts";
import { regionName } from "../texts/regions.ts";
import { saidDate } from "../texts/date.ts";
import { scoreWorks } from "../texts/frame.tsx";
import * as say from "../texts/game.ts";
import type { Route } from "./+types/game";
import "../feel.css";

const ownRegion = (region: ReturnType<typeof planet.regionOf>) => region && { name: region.name === null ? null : regionName(region.name) };

/** Nobody misses them so much that the page may fail with them. */
const GameVideos = lazy(() => again(() => import("../components/game-videos"))().catch(() => ({ default: () => null })));

export async function loader({ params, url, request, context }: Route.LoaderArgs) {
  const side = readSide(url.searchParams);
  const id = gameIdFromPath(params.game);
  const lookup = id === null ? null : await getGame(sql, id, new Date(), LANGUAGE === "de" ? ({ address, label }) => traitName(address, label) : undefined);
  if (!lookup) throw data(null, { status: 404 });
  // An edition's address leads to its main game, which may change with the next import.
  if (lookup.found === "folded") throw redirect(withSide(gamePath(lookup.main), side));
  if (lookup.found === "merged") throw redirect(withSide(gamePath(lookup.into), side), 301);
  const path = gamePath(lookup.page.game);
  if (`/game/${params.game}` !== path) throw redirect(withSide(path, side), 301);
  const shown = await inOwnTitles(lookup.page);
  const { similar } = shown;
  // Its own name in another language stands among its other names.
  const isRenamed = shown.game.name !== lookup.page.game.name;
  const game = isRenamed ? { ...shown.game, alternativeNames: [lookup.page.game.name, ...shown.game.alternativeNames.filter((name) => name !== shown.game.name)] } : shown.game;
  context.set(sharedGame, { id: game.id, name: game.name, coverImageId: game.coverImageId, erotic: lookup.erotic });
  const [videos, areas, why, inGerman] = await Promise.all([
    hasSecret("YOUTUBE_API_KEY") ? gameVideos(sql, game.id, LANGUAGE) : [],
    ownAreas(sql, game.id),
    alike(sql, game.id, similar.map((other) => other.id)),
    LANGUAGE === "de" ? germanTextOf(sql, game.id) : null,
  ]);
  return { ...shown, videos, game: LANGUAGE === "de" ? { ...game, inGerman } : game, areas, why, region: ownRegion(planet.regionOf(game.id)), reader: forReader(lookup.page.offered, request.headers.get("accept-language")) };
}

/** The page names the reader's own language and age rating, so nobody else may be sent the same copy. */
export const headers = () => ({ vary: "Accept-Language" });

/** Another side changes how big the covers hang, and the browser knows that by itself. */
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return currentUrl.pathname === nextUrl.pathname && readSide(currentUrl.searchParams) !== readSide(nextUrl.searchParams) ? false : defaultShouldRevalidate;
}

/** The most similar always hang. Of the others, those that fill the wall. */
function chooseWall<T extends GameCard>(similar: T[], side: Side, columns?: number): T[] {
  return fillWall(similar.map((game) => coverSize(game, side)), { keep: 6, least: 8 }, { withNotes: true, columns }).map((index) => similar[index]!);
}

export default function Game({ loaderData }: Route.ComponentProps) {
  // A new page for every game, so that its score lands anew.
  return <Page key={loaderData.game.id} {...loaderData} />;
}

/** Games whose score has landed since the page was loaded. Coming back to one is no news. */
const landed = new Set<number>();

function Page({ videos, game, sources, critics, awards, ways, offered, reader, facts, releases, websites, stores, wikidataLinks, folded, versions, mods, similar, areas, why, region }: Route.ComponentProps["loaderData"]) {
  // Always the same piece. When the page draws anew before the script of the videos is there, React would take them away and bring them back.
  const film = useMemo(() => videos.length > 0 && <Suspense fallback={null}><GameVideos clips={videos} art={game.scene?.imageId} cover={game.coverImageId} /></Suspense>, [videos, game]);
  const editions = folded.filter((entry) => entry.kind === "edition");
  const addons = folded.filter((entry) => entry.kind === "addon");
  const [isNew] = useState(() => !landed.has(game.id));
  useEffect(() => void landed.add(game.id), [game.id]);
  const score = useRef<HTMLSpanElement>(null);
  useWaitUntilSeen(score);
  const own = useOwnMatch(game.id);
  const summary = summaryOf(game);
  const side = useSide();
  const forBoth = useMemo(() => chooseWall(similar, "both"), [similar]);
  const hung = useMemo(() => (side === "both" ? forBoth : chooseWall(similar, side, columnsOf(forBoth.map((other) => coverSize(other, "both")), "desk", { withNotes: true }))),
    [similar, side, forBoth],
  );
  return (
    <main id="content">
      <GameHead game={game} />
      {game.scene && <Scene picture={game.scene} />}
      <article className="game" data-scene={game.scene ? "" : undefined}>
        <header className="game-head">
          <div className="game-side">
            <div className="game-cover" style={coverArt(game.coverImageId)}>
              <Cover imageId={game.coverImageId} name={game.name} sizes={game.scene ? "(max-width: 760px) 36vw, 400px" : "(max-width: 760px) 66vw, 540px"} first />
              <WayBack game={game} region={region} />
            </div>
            <OwnTake game={game} own={own} />
          </div>
          <div className="game-words">
            <h1 style={titleSize(game.name)} data-long={room(game.name) > LONG_NAME || undefined}>
              <Name title>{game.name}</Name>
            </h1>
            <p className="game-line">
              {[
                game.typeId === GAME_TYPE.main ? null : game.type,
                game.releaseLabel === null ? say.noDateYet : saidDate(game.releaseLabel),
                facts.developers.length > 0 && say.madeBy(facts.developers.slice(0, 2)),
                game.status && say.statusInLine(game.status),
              ]
                .filter(Boolean).join(", ")}
            </p>
            {facts.platforms.length > 0 && <p className="runs-on">{say.runsOn(listed(facts.platforms.map((platform) => shortPlatform(platform.name))))}</p>}
            <OnYourComputer game={game.id} />
            <OwnFeel game={game} areas={areas} yours={own.data?.yours} off={own.data?.off} />
            <section aria-labelledby="score-heading" className="game-score" data-new={isNew || undefined}>
              <h2 id="score-heading" className="visually-hidden">{say.score}</h2>
              <div className="score-row">
                <span ref={score} className="score-big">
                  <Score game={game} look="ring" />
                  {isNew && game.scoreState === "complete" && <Pixels effect="burst" strength={coverSize(game, "both")} />}
                  {game.critics === null && game.players === null && missingScoreText(game.scoreState) && <Pixels effect="ghost" />}
                </span>
                <SideNote game={game} />
              </div>
              <Verdict game={game} />
              <HowToPlay ways={ways} offered={offered} forReader={reader} />
              {region && <Piece game={game} region={region} on="phone" />}
              <Awards awards={awards} />
              <Sources sources={sources} scored={game.scoreState === "complete"} />
              <Critics critics={critics} />
            </section>
          </div>
        </header>
        {region && <Piece game={game} region={region} on="desk" />}

        {film}
        <div className="game-about" data-later="">
          {summary && (
            <section aria-labelledby="about-heading">
              <h2 id="about-heading">{say.about}</h2>
              <p className="summary" lang={langOf(summary.language)}>{summary.text}</p>
            </section>
          )}
          <Facts facts={facts} languages={offered.languages} alternativeNames={game.alternativeNames} />
        </div>

        <section data-later="">
          <header className="section-head">
            <h2>{say.similar}</h2>
            {areas.length > 0 && (
              <p>
                <Link to={mixPath({ ...EMPTY_MIX, like: [game.id] }, { side })}>{say.allThatFeel}</Link>
              </p>
            )}
          </header>
          {similar.length > 0 ? (
            <>
              <SideSwitch />
              <Wall games={hung} forBoth={forBoth} noteLines={3} note={(other) => (why[other.id] ? whyAlike(why[other.id]!) : shortReason(other.reason))} />
            </>
          ) : (
            <p>{say.nothingSimilar}</p>
          )}
        </section>

        {versions.length > 0 && (
          <section data-later="">
            <h2>{say.otherVersions}</h2>
            <Strip games={versions} name="versions" note={(version) => version.type && `, ${version.type}`} />
          </section>
        )}
        {mods.total > 0 && (
          <section data-later="">
            <h2>{say.mods}</h2>
            {mods.total > mods.games.length && (
              <p>
                {say.bestKnown(mods.games.length, mods.total)}
              </p>
            )}
            <Strip games={mods.games} name="mods" />
          </section>
        )}
        <div className="game-more" data-later="">
          <Releases releases={releases} />
          <Folded says={say.editions} games={editions} />
          <Folded says={say.addons} games={addons} />
          <Elsewhere igdbUrl={game.igdbUrl} websites={websites} stores={stores} wikidataLinks={wikidataLinks} />
        </div>
      </article>
      <WayRound game={game} region={region} />
    </main>
  );
}

/** "Sudden insight and humor, too. More fighting." */
function whyAlike({ both, more }: Alike): string {
  const asSentence = (words: string) => `${words[0]!.toUpperCase()}${words.slice(1)}.`;
  return [say.alikeIn(both), more].flatMap((words) => (words ? asSentence(words) : [])).join(" ");
}

/** Which series or developer it is stands in the facts right above. */
function shortReason(reason: string): string {
  return reason.replace(say.RELATED, "$1");
}

/** On a small screen the score may be further down. It lands when someone can see it. */
function useWaitUntilSeen(element: RefObject<HTMLElement | null>) {
  useEffect(() => {
    let observer: IntersectionObserver | undefined;
    // Only the next picture knows of its animations without being made for it.
    const soon = requestAnimationFrame(() => {
      const landing = element.current?.getAnimations({ subtree: true }) ?? [];
      if (landing.length === 0) return;
      observer = new IntersectionObserver(
        ([entry]) => {
          for (const animation of landing) {
            if (entry?.isIntersecting) animation.play();
            else {
              animation.pause();
              animation.currentTime = 0;
            }
          }
          if (entry?.isIntersecting) observer?.disconnect();
        },
        { threshold: 0.6 },
      );
      if (element.current) observer.observe(element.current);
    });
    return () => {
      cancelAnimationFrame(soon);
      observer?.disconnect();
    };
  }, [element]);
}

/** "PC (Microsoft Windows)" is PC to everyone. The facts below have the full name. */
function shortPlatform(name: string): string {
  return name.replace(/^PC \(.*\)$/, "PC");
}

/** The first few, and how many more there are. The facts below have them all. */
function listed(names: string[], most = 5): string {
  const [shown, rest] = [names.slice(0, most), names.length - most];
  if (rest > 0) return say.andMore(shown.join(", "), rest);
  return new Intl.ListFormat(LANGUAGE, { type: "conjunction" }).format(shown);
}

/** A name of one short word fills its column. A long word or a long name gets smaller letters, so that nothing is cut off. */
function titleSize(name: string): CSSProperties {
  const longest = longestPiece(withItsNumber(name).replaceAll("-", " "));
  const most = TITLE_STEPS.find(({ letters }) => room(name) <= letters)!;
  return { "--most": `min(${most.rem}rem, ${most.share}cqw)`, "--letters": Math.max(longest, 4).toFixed(1) } as CSSProperties;
}

/** From here on a name takes three lines or more on a phone, and is set smaller where the game's own words follow it. */
const LONG_NAME = 22;

/** Up to how many letters, the largest size, and on a phone the share of the column's width. */
const TITLE_STEPS = [
  { letters: 11.5, rem: 7.75, share: 24 },
  { letters: 22, rem: 5.75, share: 19 },
  { letters: 37, rem: 4.5, share: 15 },
  { letters: 58, rem: 3.5, share: 12.5 },
  { letters: 96, rem: 2.75, share: 10.5 },
  // The longest name has 252 letters, and the score should still be on the first screen.
  { letters: Infinity, rem: 1.875, share: 6.5 },
];

/** Says in words what is behind the number, or what is missing for one. */
function SideNote({ game }: { game: GamePage["game"] }) {
  if (game.scoreState === "none") {
    return (
      <p className="no-votes">
        <strong>{missingScoreText("none")}</strong> {say.nobodyRated}{" "}
        <Link to="/about#no-score">{say.whatItNeeds}</Link>
      </p>
    );
  }
  return (
    <dl className="sides">
      <Side side="critics" score={game.critics} votes={game.criticVotes} />
      <Side side="players" score={game.players} votes={game.playerVotes} />
    </dl>
  );
}

function Side({ side, score, votes }: { side: "critics" | "players"; score: number | null; votes: number }) {
  return (
    <div className={side}>
      <dt>{SIDES[side]}</dt>
      <dd>
        {score !== null && <strong>{wholeScore(score)}</strong>} {say.sideText(side, score !== null, votes)}
        <MadeUp />
      </dd>
    </div>
  );
}

/** What the two sides make of each other, or why there is no score. */
function Verdict({ game }: { game: GamePage["game"] }) {
  if (game.scoreState === "none") return null;
  const missing = missingScoreText(game.scoreState);
  if (missing) {
    return (
      <p className="verdict">
        <strong>{missing}</strong> <Link to="/about#no-score">{say.whatItNeeds}</Link>
      </p>
    );
  }
  if (game.critics === null || game.players === null) return null;
  const apart = wholeScore(game.critics) - wholeScore(game.players);
  return (
    <p className="verdict">
      <strong>
        {Math.abs(apart) <= AGREE
          ? say.agree
          : apart > 0 ? say.criticsMore(apart) : say.playersMore(-apart)}
      </strong>{" "}
      <Link to="/about">{scoreWorks}</Link>
    </p>
  );
}

/** Within this many points the two sides say the same. */
const AGREE = 3;

/** Critics that only Wikidata knows count as Wikipedia's, but a reader finds them there. */
const siteOf = ({ source, urls: [url] }: SourceScore) => SOURCES[url?.startsWith(SOURCES.wikidata.url) ? "wikidata" : source].title;

function Sources({ sources, scored }: { sources: SourceScore[]; scored: boolean }) {
  if (sources.length === 0) return null;
  return (
    <>
      <table className="sources">
        <caption>
          {scored ? say.whereFrom : say.whatTheySay}
          <MadeUp />
        </caption>
        <thead>
          <tr>
            <th scope="col">{say.columns.source}</th>
            <th scope="col">{say.columns.says}</th>
            <th scope="col">{say.columns.counts}</th>
            <th scope="col">{say.columns.reviews}</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source) => (
            <tr key={`${source.source} ${source.audience}`} data-source={source.source} data-audience={source.audience}>
              <th scope="row" className={source.audience}>
                {say.sourceOf(siteOf(source), source.audience)}
              </th>
              <td>
                {sourceText(source)}
                {source.extras && <Extras {...source.extras} />}
              </td>
              {source.counted === null ? <td>{say.tooFewToCount}</td> : <td data-label={say.columns.counts}>{wholeScore(source.counted)}</td>}
              <td>
                {source.urls.map((url, index) => (
                  <a key={url} href={url}>
                    {say.readOn(siteOf(source))}
                    {source.urls.length > 1 && ` (${index + 1})`}
                    <Icon name="out" />
                  </a>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {[...new Set(sources.map(({ source }) => entryOf(source).notice))].map((notice) => notice && <p key={notice} className="source-credit">{notice}</p>)}
    </>
  );
}

function Extras({ recent, deck }: NonNullable<SourceScore["extras"]>) {
  if (!recent && !deck) return null;
  return (
    <ul>
      {recent && <li>{say.inLastDays(shareText(recent), RECENT_DAYS)}</li>}
      {deck && <li>{say.onSteamDeck(shareText(deck))}</li>}
    </ul>
  );
}

const shareText = ({ positive, votes }: { positive: number; votes: number }) => say.share(Math.round((positive / votes) * 100), votes);

function sourceText(source: SourceScore): string {
  if (source.measure === "positive-share") return say.arePositive(shareText({ positive: source.rawValue, votes: source.votes }));
  return say.rated(source.rawValue, source.scaleMax, source.votes, source.audience);
}

function Facts({ facts, languages, alternativeNames }: { facts: GamePage["facts"]; languages: Language[]; alternativeNames: string[] }) {
  const namesOf = (kind: "voices" | "texts") => languages.filter((language) => language[kind]).map(({ name }) => name);
  return (
    <section aria-labelledby="facts-heading">
      <h2 id="facts-heading">{say.facts}</h2>
      <dl className="facts" id="languages">
        <LinkedFact name={say.fact.platforms} values={facts.platforms} filter="platform" />
        <LinkedFact name={say.fact.genres} values={facts.genres} filter="genre" />
        <LinkedFact name={say.fact.themes} values={facts.themes} filter="theme" />
        <Fact name={say.fact.perspective} values={facts.perspectives} />
        <Fact name={say.fact.voices} values={namesOf("voices")} />
        <Fact name={say.fact.texts} values={namesOf("texts")} />
        <Fact name={say.fact.developer} values={facts.developers} />
        <Fact name={say.fact.publisher} values={facts.publishers} />
        <Fact name={say.fact.others} values={facts.otherCompanies} />
        <Fact name={say.fact.series} values={facts.series} />
        <Fact name={say.fact.names} values={alternativeNames} />
      </dl>
    </section>
  );
}

function Fact({ name, values }: { name: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <>
      <dt>{name}</dt>
      <dd>
        <ul>
          {[...new Set(values)].map((value) => (
            <li key={value}>
              <Name>{value}</Name>
            </li>
          ))}
        </ul>
      </dd>
    </>
  );
}

function LinkedFact({ name, values, filter }: { name: string; values: Named[]; filter: string }) {
  if (values.length === 0) return null;
  return (
    <>
      <dt>{name}</dt>
      <dd>
        <ul>
          {values.map((value) => (
            <li key={value.name}>
              {value.slug ? <Link to={`/games?${filter}=${encodeURIComponent(value.slug)}`}>{value.name}</Link> : value.name}
            </li>
          ))}
        </ul>
      </dd>
    </>
  );
}

function Releases({ releases }: { releases: GamePage["releases"] }) {
  if (releases.length === 0) return null;
  return (
    <section>
      <h2>{say.releases}</h2>
      <ul className="releases">
        {releases.map((release) => (
          <li key={`${release.label} ${release.region} ${release.status}`}>
            {saidDate(release.label)}: {release.platforms.map(say.platformName).join(", ")}
            {release.region && ` (${say.region(release.region)})`}
            {release.status && `, ${release.status}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Folded({ says: { title, many }, games }: { says: typeof say.editions; games: FoldedGame[] }) {
  if (games.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <details open={games.length <= 5}>
        <summary>
          {many(games.length)}
        </summary>
        <ul className="folded">
          {games.map((game) => (
            <li key={game.id}>
              <span className="game-name">
                <Name>{game.name}</Name>
              </span>
              {game.releaseLabel && <span>, {saidDate(game.releaseLabel)}</span>}{" "}
              {game.combined !== null && <Score game={{ ...game, critics: null, players: null }} />}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Elsewhere(props: { igdbUrl: string | null } & Pick<GamePage, "websites" | "stores" | "wikidataLinks">) {
  const links = [
    ...(props.igdbUrl ? [{ name: say.igdbSource, url: props.igdbUrl }] : []),
    ...props.stores,
    // Before the websites, because those are mostly social media and these are mostly articles and wikis.
    ...props.wikidataLinks,
    ...props.websites.map(({ type, url }) => ({ name: type, url })),
  ];
  // IGDB often knows a shop twice, as a shop and as a website. The first one is enough.
  const unique = links.filter(
    (link, index) => links.findIndex((other) => other.name.toLowerCase() === link.name.toLowerCase()) === index,
  );
  if (unique.length === 0) return null;
  return (
    <section>
      <h2>{say.elsewhere}</h2>
      <Links links={unique.slice(0, FIRST_LINKS)} />
      {unique.length > FIRST_LINKS && (
        <details>
          <summary>{say.more(unique.length - FIRST_LINKS)}</summary>
          <Links links={unique.slice(FIRST_LINKS)} />
        </details>
      )}
    </section>
  );
}

const FIRST_LINKS = 8;

function Links({ links }: { links: { name: string; url: string }[] }) {
  return (
    <ul className="elsewhere">
      {links.map((link) => (
        <li key={link.name}>
          <a href={link.url}>{link.name}</a>
        </li>
      ))}
    </ul>
  );
}
