import { data, Link, redirect } from "react-router";
import { type FoldedGame, type GamePage, getGame, type Named, type SourceScore } from "../../core/catalog/game.ts";
import { gameIdFromPath, gamePath } from "../../core/catalog/names.ts";
import { GAME_TYPE } from "../../core/igdb/terms.ts";
import { wholeScore } from "../../core/scoring/words.ts";
import { Cover, GameList } from "../components/game-list";
import { MadeUp, Score } from "../components/score";
import { sql } from "../database.server";
import type { Route } from "./+types/game";

export async function loader({ params }: Route.LoaderArgs) {
  const id = gameIdFromPath(params.game);
  const lookup = id === null ? null : await getGame(sql, id);
  if (!lookup) throw data(null, { status: 404 });
  // An edition's address leads to its main game, which may change with the next import.
  if (lookup.found === "folded") throw redirect(gamePath(lookup.main));
  const path = gamePath(lookup.page.game);
  if (`/game/${params.game}` !== path) throw redirect(path, 301);
  return lookup.page;
}

export default function Game({ loaderData }: Route.ComponentProps) {
  const { game, sources, facts, releases, websites, stores, folded, versions, mods, similar } = loaderData;
  const editions = folded.filter((entry) => entry.kind === "edition");
  const addons = folded.filter((entry) => entry.kind === "addon");
  return (
    <main>
      <title>{`${game.name}${game.releaseYear ? ` (${game.releaseYear})` : ""} - Goodplay`}</title>
      {game.summary && <meta name="description" content={game.summary.slice(0, 160)} />}
      <article className="game">
        <header>
          <Cover imageId={game.coverImageId} large />
          <h1>{game.name}</h1>
          <p>{[game.typeId === GAME_TYPE.main ? null : game.type, game.releaseLabel ?? "No release date yet", game.status].filter(Boolean).join(" · ")}</p>
        </header>

        <section aria-labelledby="score-heading">
          <h2 id="score-heading">Score</h2>
          <p>
            <Score game={game} />
          </p>
          <SideNote game={game} />
          <Sources sources={sources} />
        </section>

        {game.summary && (
          <section aria-labelledby="about-heading">
            <h2 id="about-heading">About</h2>
            <p>{game.summary}</p>
          </section>
        )}

        <Facts facts={facts} alternativeNames={game.alternativeNames} />
        <Releases releases={releases} />
        <Folded title="Editions" games={editions} />
        <Folded title="Add-ons" games={addons} />
        {versions.length > 0 && (
          <section>
            <h2>Other versions</h2>
            <GameList games={versions} note={(version) => version.type && <span className="game-type">{version.type}</span>} />
          </section>
        )}
        {mods.total > 0 && (
          <section>
            <h2>Mods</h2>
            {mods.total > mods.games.length && (
              <p>
                The best known {mods.games.length} of {mods.total.toLocaleString("en")}
              </p>
            )}
            <GameList games={mods.games} />
          </section>
        )}
        <section>
          <h2>Similar games</h2>
          {similar.length > 0 ? (
            <GameList games={similar} note={(other) => <span className="reason">{other.reason}</span>} />
          ) : (
            <p>Too little is known about this game to compare it with others.</p>
          )}
        </section>
        <Elsewhere igdbUrl={game.igdbUrl} websites={websites} stores={stores} />
      </article>
    </main>
  );
}

/** Says in words what is behind the number, or what is missing for one. */
function SideNote({ game }: { game: GamePage["game"] }) {
  if (game.scoreState === "none") return <p>Neither critics nor players have rated this game yet.</p>;
  return (
    <dl className="sides">
      <dt>Critics</dt>
      <dd>
        {sideText(game.critics, game.criticVotes, "review", "reviews")}
        <MadeUp />
      </dd>
      <dt>Players</dt>
      <dd>
        {sideText(game.players, game.playerVotes, "vote", "votes")}
        <MadeUp />
      </dd>
    </dl>
  );
}

function sideText(score: number | null, votes: number, one: string, more: string): string {
  if (votes === 0) return `No ${more} yet`;
  const count = `${votes.toLocaleString("en")} ${votes === 1 ? one : more}`;
  return score === null ? `Too few ${more} for a score (${count})` : `${wholeScore(score)} from ${count}`;
}

const SOURCE_NAMES = { igdb: "IGDB", steam: "Steam" } as const;

function Sources({ sources }: { sources: SourceScore[] }) {
  if (sources.length === 0) return null;
  return (
    <>
      <table className="sources">
        <caption>
          Where the score comes from
          <MadeUp />
        </caption>
        <thead>
          <tr>
            <th scope="col">Source</th>
            <th scope="col">Says</th>
            <th scope="col">Counts as</th>
            <th scope="col">Reviews</th>
          </tr>
        </thead>
        <tbody>
          {sources.map((source) => (
            <tr key={`${source.source} ${source.audience}`} data-source={source.source} data-audience={source.audience}>
              <th scope="row">
                {SOURCE_NAMES[source.source]} {source.audience}
              </th>
              <td>{sourceText(source)}</td>
              <td>{source.counted === null ? "Too few votes to count" : wholeScore(source.counted)}</td>
              <td>
                {source.urls.map((url, index) => (
                  <a key={url} href={url}>
                    Read on {SOURCE_NAMES[source.source]}
                    {source.urls.length > 1 && ` (${index + 1})`}
                  </a>
                ))}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        <Link to="/about">How these become one score</Link>
      </p>
      {sources.some((source) => source.source === "steam") && (
        <p className="source-credit">
          Steam review totals come from Valve's Steam Web API and are shown as they are, without any warranty. Goodplay is
          not affiliated with or endorsed by Valve. Steam is a trademark of Valve Corporation.
        </p>
      )}
    </>
  );
}

function sourceText(source: SourceScore): string {
  const votes = source.votes.toLocaleString("en");
  if (source.measure === "positive-share") {
    return `${Math.round((source.rawValue / source.scaleMax) * 100)}% of ${votes} reviews are positive`;
  }
  const unit = source.audience === "critics" ? "critic review" : "rating";
  return `${source.rawValue.toFixed(1)} of ${source.scaleMax} from ${votes} ${unit}${source.votes === 1 ? "" : "s"}`;
}

function Facts({ facts, alternativeNames }: { facts: GamePage["facts"]; alternativeNames: string[] }) {
  return (
    <section aria-labelledby="facts-heading">
      <h2 id="facts-heading">Facts</h2>
      <dl className="facts">
        <LinkedFact name="Platforms" values={facts.platforms} filter="platform" />
        <LinkedFact name="Genres" values={facts.genres} filter="genre" />
        <LinkedFact name="Themes" values={facts.themes} filter="theme" />
        <Fact name="Modes" values={facts.modes} />
        <Fact name="Perspective" values={facts.perspectives} />
        <Fact name="Developer" values={facts.developers} />
        <Fact name="Publisher" values={facts.publishers} />
        <Fact name="Also worked on it" values={facts.otherCompanies} />
        <Fact name="Series" values={facts.series} />
        <Fact name="Also known as" values={alternativeNames} />
      </dl>
    </section>
  );
}

function Fact({ name, values }: { name: string; values: string[] }) {
  if (values.length === 0) return null;
  return (
    <>
      <dt>{name}</dt>
      <dd>{values.join(", ")}</dd>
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
      <h2>Releases</h2>
      <ul className="releases">
        {releases.map((release) => (
          <li key={`${release.label} ${release.region} ${release.status}`}>
            {release.label}: {release.platforms.join(", ")}
            {release.region && ` (${release.region.replaceAll("_", " ")})`}
            {release.status && `, ${release.status}`}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Folded({ title, games }: { title: string; games: FoldedGame[] }) {
  if (games.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <details open={games.length <= 5}>
        <summary>
          {games.length} {title.toLowerCase()}
        </summary>
        <ul className="folded">
          {games.map((game) => (
            <li key={game.id}>
              <span className="game-name">{game.name}</span>
              {game.releaseLabel && <span>, {game.releaseLabel}</span>}{" "}
              {game.combined !== null && <Score game={{ ...game, critics: null, players: null }} />}
            </li>
          ))}
        </ul>
      </details>
    </section>
  );
}

function Elsewhere(props: { igdbUrl: string | null; websites: GamePage["websites"]; stores: GamePage["stores"] }) {
  const links = [
    ...(props.igdbUrl ? [{ name: "IGDB, the source of these facts", url: props.igdbUrl }] : []),
    ...props.stores,
    ...props.websites.map(({ type, url }) => ({ name: type, url })),
  ];
  // IGDB often knows a shop twice, as a shop and as a website. The first one is enough.
  const unique = links.filter(
    (link, index) => links.findIndex((other) => other.name.toLowerCase() === link.name.toLowerCase()) === index,
  );
  if (unique.length === 0) return null;
  return (
    <section>
      <h2>Elsewhere</h2>
      <ul>
        {unique.map((link) => (
          <li key={link.url}>
            <a href={link.url}>{link.name}</a>
          </li>
        ))}
      </ul>
    </section>
  );
}
