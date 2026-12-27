import { readCatalogQuery } from "../../core/catalog/query.ts";
import { findGames, type GameCard } from "../../core/catalog/search.ts";
import { RULES } from "../../core/scoring/score.ts";
import { SOURCES } from "../../core/sources.ts";
import { GameLink } from "../back/game-link";
import { Cover } from "../components/cover";
import { Name } from "../components/name";
import { PageHead } from "../components/page-head";
import { inOwnTitles } from "../titles.server.ts";
import { Ring, Score } from "../components/score";
import { sql } from "../database.server";
import { remember } from "../remember.server";
import { type CoverSize, coverSize, GROWS_AT } from "../wall/cover-size.ts";
import type { Route } from "./+types/about";
import "../about.css";
import * as say from "../texts/about.tsx";
import { scoreWorks } from "../texts/frame.tsx";
import { inDigits } from "../../core/language.ts";

/** Every size, with the points it stands for. */
const [FIRST, SECOND, THIRD] = GROWS_AT.both;
const SIZES = [
  { size: 1, from: 1, points: say.below(FIRST) },
  { size: 2, from: FIRST, points: say.between(FIRST, SECOND - 1) },
  { size: 3, from: SECOND, points: say.between(SECOND, THIRD - 1) },
  { size: 4, from: THIRD, points: say.andUp(THIRD) },
] satisfies { size: CoverSize; from: number; points: string }[];

const LINKS = {
  igdb: <a href="https://www.igdb.com/">IGDB.com</a>,
  wikipedia: <a href="https://en.wikipedia.org/">Wikipedia</a>,
  wikidata: <a href="https://www.wikidata.org/">Wikidata</a>,
  steam: <a href="https://store.steampowered.com/">Steam</a>,
};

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

export const loader = async () => ({ examples: await inOwnTitles(await examples()) });

export default function About({ loaderData }: Route.ComponentProps) {
  return (
    <main id="content" className="about">
      <PageHead title={scoreWorks} description={say.about} path="/about" />
      <h1>{scoreWorks}</h1>
      <section>
        <h2>{say.twoSides}</h2>
        <figure className="about-ring">
          <Ring critics={94} players={78}>
            <span className="score-value">86</span>
          </Ring>
          <figcaption>
            <small>{say.forExample}</small>
            <span className="critics">{say.onLeft(94)}</span>
            <span className="players">{say.onRight(78)}</span>
            <span>{say.middle(86)}</span>
          </figcaption>
        </figure>
        <p>{say.fewVotes}</p>
        <table>
          <caption>{say.votesNeeded}</caption>
          <thead>
            <tr>
              <th scope="col">{say.columns.source}</th>
              <th scope="col">{say.columns.least}</th>
              <th scope="col">{say.columns.start}</th>
            </tr>
          </thead>
          <tbody>
            {RULES.map(({ key, source, audience, minimumVotes, averageVotes }) => (
              <tr key={key}>
                <th scope="row">{say.sourceOf(SOURCES[source].title, audience)}</th>
                <td>{minimumVotes}</td>
                <td>{inDigits(averageVotes)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>{say.onSteam}</p>
      </section>
      <section id="sizes">
        <h2>{say.biggerCovers}</h2>
        <ol className="about-sizes">
          {SIZES.map(({ size, points }, index) => (
            <li key={size} data-size={size}>
              <Example game={loaderData.examples[index]!} points={points} />
            </li>
          ))}
        </ol>
        <p>{say.oneSide}</p>
        <p>{say.playersGrow(GROWS_AT.players.slice(0, 2), GROWS_AT.players[2]!)}</p>
      </section>
      <section id="no-score">
        <h2>{say.noScore}</h2>
        <p>{say.tooFew}</p>
        <p>{say.among}</p>
      </section>
      <section id="sources">
        <h2>{say.sources}</h2>
        {say.fromSources(LINKS).map((text, at) => <p key={at}>{text}</p>)}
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
