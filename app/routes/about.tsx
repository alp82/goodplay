import { Link } from "react-router";
import { gamePath } from "../../core/catalog/names.ts";
import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames, type GameCard } from "../../core/catalog/search.ts";
import { ruleEntries } from "../../core/scoring/score.ts";
import { Cover } from "../components/cover";
import { Name } from "../components/name";
import { PageHead } from "../components/page-head";
import { Ring, Score } from "../components/score";
import { sql } from "../database.server";
import { remember } from "../remember.server";
import { type CoverSize, coverSize, GROWS_AT } from "../wall/cover-size.ts";
import type { Route } from "./+types/about";

const SOURCE_NAMES: Record<string, string> = {
  "igdb:critics": "IGDB critics",
  "igdb:players": "IGDB players",
  "steam:players": "Steam players",
  "wikipedia:critics": "Wikipedia critics",
};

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
      <PageHead title="How the score works" description="How Goodplay makes one score out of critics and players, which sources it takes, and when there is none." path="/about" />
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
          The score goes from 0 to 100. Critics count half and players count half, no matter how many sources each side has.
          When players speak through two sources, the one with more votes weighs more.
        </p>
        <p>
          A few votes say little. So every source starts with some votes at the average of all games, and a game has to win
          them over. With many votes this makes no difference, with few it keeps the number careful. Steam starts with the most:
          whoever buys a small game there mostly knew that they would like it.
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
            {ruleEntries().map(([key, rule]) => (
              <tr key={key}>
                <th scope="row">{SOURCE_NAMES[key]}</th>
                <td>{rule.minimumVotes}</td>
                <td>{rule.averageVotes.toLocaleString("en")}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Steam doesn't collect ratings, only whether a review is positive. Many good games reach 95 percent there, and few
          reach a rating of 95. So a share counts as the rating that as many games reach, measured on the games that have both.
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
          On every wall the size of a cover is the score. It grows at {FIRST}, {SECOND} and {THIRD} points. If only critics or only players have
          spoken, that is half a score, and the cover is one size smaller than their number would make it. A game without a
          score has the smallest cover. That says nothing about the game, only that we don't know yet.
        </p>
        <p>
          Above every wall you choose whose scores count: critics, players or both. For critics alone the points are{" "}
          {GROWS_AT.critics.slice(0, 2).join(", ")} and {GROWS_AT.critics[2]}. Players hand out very high scores more often, so for them
          alone a cover grows at {GROWS_AT.players.slice(0, 2).join(", ")} and {GROWS_AT.players[2]}. A game the chosen side hasn't scored keeps the smallest
          cover, and comes last among the highest scores.
        </p>
        <p>
          How large a size is on your screen depends on what else hangs there. Compare covers on one wall, not between two.
        </p>
      </section>
      <section id="no-score">
        <h2>When there is no score</h2>
        <p>
          Most games have too few votes for a score. If only critics or only players have spoken, we show their number and say whose it is, but no combined score. If
          there are too few votes on both sides, we say so and only list what each source has.
        </p>
        <p>
          When games are ordered by score, a game with one side is placed as if the other side mostly agreed, and a score from few
          votes stands a little further back. The filter for a lowest score only lets games through that have both sides.
        </p>
      </section>
      <section id="sources">
        <h2>Our sources</h2>
        <p>
          Games, covers, critic averages and player ratings come from <a href="https://www.igdb.com/">IGDB.com</a>. IGDB
          doesn't say which critics are behind its average. Critics of a port that came more than a year after the game don't count for it.
        </p>
        <p>
          What single magazines and sites gave a game comes from the articles on <a href="https://en.wikipedia.org/">Wikipedia</a> and
          from <a href="https://www.wikidata.org/">Wikidata</a>. Where IGDB has fewer than three critics, they are the critics of our score.
        </p>
        <p>
          Steam review totals come from the Steam Web API by Valve. They count the reviews in every language
          on <a href="https://store.steampowered.com/">Steam</a>, for all editions of a game together, without the periods Steam marks as off-topic. Steam's own
          score only counts people who bought the game there. We count everyone, because hardly anyone buys a free game. We
          store the totals only, never a review or who wrote it.
        </p>
        <p>
          Names in more languages, and years and links to Wikipedia, wikis, stores and official websites that IGDB doesn't have, come
          from <a href="https://www.wikidata.org/">Wikidata</a>. Its data is free for everyone to use.
        </p>
        <p>
          Steam data is provided as is and as available, with all faults and without warranties of any kind, and Valve is not
          liable for any damages from its use. Steam and the Steam logo are trademarks of Valve Corporation. Goodplay is not
          affiliated with or endorsed by Valve or IGDB.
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
    <Link to={gamePath(game)} className="example">
      <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 45vw, 300px" />
      <span>
        <strong>{points}</strong>
        <span className="game-name">
          <Name>{game.name}</Name>
        </span>
        <Score game={game} />
      </span>
    </Link>
  );
}
