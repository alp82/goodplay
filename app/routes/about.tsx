import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames, type GameCard } from "../../core/catalog/search.ts";
import { RULES } from "../../core/scoring/score.ts";
import { SOURCES } from "../../core/sources.ts";
import { GameLink } from "../back/game-link";
import { Cover } from "../components/cover";
import { Name } from "../components/name";
import { PageHead } from "../components/page-head";
import { Ring, Score } from "../components/score";
import { sql } from "../database.server";
import { remember } from "../remember.server";
import { type CoverSize, coverSize, GROWS_AT } from "../wall/cover-size.ts";
import type { Route } from "./+types/about";
import "../about.css";

/** Every size, with the points it stands for. */
const [FIRST, SECOND, THIRD] = GROWS_AT.both;
const SIZES = [
  { size: 1, from: 1, points: `Below ${FIRST}` },
  { size: 2, from: FIRST, points: `${FIRST} to ${SECOND - 1}` },
  { size: 3, from: SECOND, points: `${SECOND} to ${THIRD - 1}` },
  { size: 4, from: THIRD, points: `${THIRD} and up` },
] satisfies { size: CoverSize; from: number; points: string }[];

const TEN_MINUTES = 600_000;

/** A well-known game of every size, where the catalog has one. The page is about the score, so it is there without them, too. */
const examples = remember(
  async (): Promise<(GameCard | null)[]> => {
    const lists = await Promise.all(
      SIZES.map(({ from }) => findGames(sql, readCatalogQuery(new URLSearchParams({ score: String(from), sort: "popular" })))),
    );
    return SIZES.map(({ size }, index) => lists[index]!.games.find((game) => game.coverImageId && coverSize(game, "both") === size) ?? null);
  },
  { instead: SIZES.map(() => null), goodFor: () => TEN_MINUTES },
);

export const loader = async () => ({ examples: await examples() });

export default function About({ loaderData }: Route.ComponentProps) {
  return (
    <main id="content" className="about">
      <PageHead title="How the score works" description="How GoodPlay makes one score out of critics and players, which sources it takes, and when there is none." path="/about" />
      <h1>How the score works</h1>
      <section>
        <h2>One score from two sides</h2>
        <figure className="about-ring">
          <Ring critics={94} players={78}>
            <span className="score-value">86</span>
          </Ring>
          <figcaption>
            <small>For example</small>
            <span className="critics">Critics on the left: 94</span>
            <span className="players">Players on the right: 78</span>
            <span>The score is the middle: 86</span>
          </figcaption>
        </figure>
        <p>
          A few votes say little. So every source starts with some votes at the average of all games, and a game has to win them over.
        </p>
        <table>
          <caption>Votes each source needs</caption>
          <thead>
            <tr>
              <th scope="col">Source</th>
              <th scope="col">Votes to count at all</th>
              <th scope="col">Votes at the average to start with</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map(({ key, source, audience, minimumVotes, averageVotes }) => (
              <tr key={key}>
                <th scope="row">{`${SOURCES[source].title} ${audience}`}</th>
                <td>{minimumVotes}</td>
                <td>{averageVotes.toLocaleString("en")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          On Steam a review is positive or negative, and most are positive. So 95 percent there don't count as a rating of 95, but as one
          that as many games reach.
        </p>
      </section>
      <section id="sizes">
        <h2>Why some covers are bigger</h2>
        <ol className="about-sizes">
          {SIZES.map(({ size, points }, index) => (
            <li key={size} data-size={size}>
              <Example game={loaderData.examples[index]!} points={points} />
            </li>
          ))}
        </ol>
        <p>
          With only critics or only players a cover is one size smaller. Without a score it is the smallest, and that says nothing about the game.
        </p>
        <p>
          Players give very high scores more often. For them alone covers grow at {GROWS_AT.players.slice(0, 2).join(", ")} and {GROWS_AT.players[2]} points.
        </p>
      </section>
      <section id="no-score">
        <h2>When there is no score</h2>
        <p>Most games have too few votes for one. If only critics or only players have spoken, we show their number and say whose it is.</p>
        <p>
          Among the highest scores such a game stands where it would if the other side mostly agreed. Few votes put it a little further back.
        </p>
      </section>
      <section id="sources">
        <h2>Our sources</h2>
        <p>
          Games, covers, critic averages and player ratings come from <a href="https://www.igdb.com/">IGDB.com</a>. Critics of a port that came
          more than a year after the game don't count.
        </p>
        <p>
          What single magazines and sites gave a game comes from <a href="https://en.wikipedia.org/">Wikipedia</a> and{" "}
          <a href="https://www.wikidata.org/">Wikidata</a>. Our score takes their critics or IGDB's, whichever are more.
        </p>
        <p>
          Review totals come from the Steam Web API by Valve: all languages and editions, without the periods
          that <a href="https://store.steampowered.com/">Steam</a> marks as off-topic, and also from people who didn't buy the game there. We never store a
          review or who wrote it.
        </p>
        <p>
          The filter for ages goes by the age ratings that IGDB lists, such as USK, PEGI and ESRB, and by Steam's where a game has none.
        </p>
        <p>
          Awards, and names, years and links that IGDB doesn't have, come from <a href="https://www.wikidata.org/">Wikidata</a>.
        </p>
        <p>
          Steam data is provided as is and as available, with all faults and without warranties of any kind, and Valve is not
          liable for any damages from its use. Steam and the Steam logo are trademarks of Valve Corporation. GoodPlay is not
          affiliated with or endorsed by Valve, IGDB or any other of these sources.
        </p>
      </section>
    </main>
  );
}

function Example({ game, points }: { game: GameCard | null; points: string }) {
  if (!game) {
    return (
      <span className="example">
        <span className="cover" />
        <strong>{points}</strong>
      </span>
    );
  }
  return (
    <GameLink game={game} list="examples" className="example">
      <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 45vw, 300px" />
      <span>
        <strong>{points}</strong>
        <span className="game-name">
          <Name>{game.name}</Name>
        </span>
        <Score game={game} />
      </span>
    </GameLink>
  );
}
