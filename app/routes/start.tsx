import { Link } from "react-router";
import { getStartPage } from "../../core/catalog/overview.ts";
import { GameList } from "../components/game-list";
import { SearchForm } from "../components/search-form";
import { sql } from "../database.server";
import type { Route } from "./+types/start";

export function loader() {
  return getStartPage(sql);
}

export default function Start({ loaderData }: Route.ComponentProps) {
  const { games, scored, best, newest, popular } = loaderData;
  return (
    <main>
      <title>Goodplay: find a game worth playing</title>
      <meta
        name="description"
        content="Search video games of all kinds, with one score from critics and players and where it comes from."
      />
      <h1>Find a game worth playing</h1>
      <SearchForm />
      {games === 0 ? (
        <p>
          The catalog is empty. Import it with <code>npm run import</code>, or look at made-up data with{" "}
          <code>npm run demo</code>.
        </p>
      ) : (
        <p>
          <Link to="/games">{games.toLocaleString("en")} games</Link>.{" "}
          <Link to="/games?score=1&sort=best">{scored.toLocaleString("en")} of them</Link> have enough votes from critics and players
          for a score.
        </p>
      )}
      <Section title="Most popular" more="/games" games={popular} />
      <Section title="New releases" more="/games?sort=newest" games={newest} />
      <Section title="Highest scores" more="/games?sort=best" games={best} />
    </main>
  );
}

function Section({ title, more, games }: { title: string; more: string; games: Route.ComponentProps["loaderData"]["best"] }) {
  if (games.length === 0) return null;
  return (
    <section>
      <h2>{title}</h2>
      <GameList games={games} />
      <p>
        <Link to={more}>
          More<span className="visually-hidden"> in {title}</span>
        </Link>
      </p>
    </section>
  );
}
