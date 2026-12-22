import { ruleEntries } from "../../core/scoring/score.ts";

const SOURCE_NAMES: Record<string, string> = {
  "igdb:critics": "IGDB critics",
  "igdb:players": "IGDB players",
  "steam:players": "Steam players",
};

export default function About() {
  return (
    <main>
      <title>How the score works - Goodplay</title>
      <h1>How the score works</h1>
      <section>
        <h2>One score from two sides</h2>
        <p>
          The score goes from 0 to 100. Critics count half and players count half, no matter how many sources each side has.
          When players speak through two sources, both count the same.
        </p>
        <p>
          A few votes say little. So every source starts with some votes at the average of all games, and a game has to win
          them over. With many votes this makes no difference, with few it keeps the number careful.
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
                <td>{rule.averageVotes}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>
          Steam doesn't collect ratings, only whether a review is positive. Many good games reach 95 percent there, and few
          reach a rating of 95. So a share counts as the rating that as many games reach, measured on the games that have both.
        </p>
      </section>
      <section>
        <h2>When there is no score</h2>
        <p>
          Most games have too few votes for a score. If only critics or only players have spoken, we show their number and say whose it is, but no combined score. If
          there are too few votes on both sides, we say so and only list what each source has.
        </p>
        <p>
          When games are ordered by score, a game with one side is placed as if the other side were average. The filter for a
          lowest score only lets games through that have both sides.
        </p>
      </section>
      <section id="sources">
        <h2>Our sources</h2>
        <p>
          Games, covers, critic averages and player ratings come from <a href="https://www.igdb.com/">IGDB.com</a>. IGDB
          doesn't say which critics are behind its average.
        </p>
        <p>
          Steam review totals come from the Steam Web API by Valve. They count the reviews in every language
          on <a href="https://store.steampowered.com/">Steam</a>, without the periods Steam marks as off-topic. Steam's own
          score only counts people who bought the game there. We count everyone, because hardly anyone buys a free game. We
          store the totals only, never a review or who wrote it.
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
