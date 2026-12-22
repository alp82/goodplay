import { Form, Link, useNavigation } from "react-router";
import { type FilterOption, getFilterOptions } from "../../core/catalog/overview.ts";
import { type CatalogQuery, catalogPath, COUNT_LIMIT, readCatalogQuery, SORTS } from "../../core/catalog/query.ts";
import { findGames } from "../../core/catalog/search.ts";
import { GameList } from "../components/game-list";
import { sql } from "../database.server";
import type { Route } from "./+types/games";

export async function loader({ url }: Route.LoaderArgs) {
  const query = readCatalogQuery(url.searchParams);
  const [result, options] = await Promise.all([findGames(sql, query), getFilterOptions(sql)]);
  return { query, result, options };
}

export default function Games({ loaderData }: Route.ComponentProps) {
  const { query, result, options } = loaderData;
  const busy = useNavigation().state === "loading";
  return (
    <main>
      <title>{query.text ? `${query.text} - Goodplay` : "All games - Goodplay"}</title>
      <h1>{query.text ? `Games for "${query.text}"` : "All games"}</h1>
      {/* A new form for every query, so that its fields follow the URL when someone goes back. */}
      <FilterForm key={catalogPath(query)} query={query} options={options} />
      <section aria-label="Results" aria-busy={busy}>
        <p>
          <output>{countText(result)}</output>
        </p>
        <GameList
          games={result.games}
          note={(game) => game.matchedName && <span className="matched-name">Found as {game.matchedName}</span>}
        />
        {result.games.length === 0 && (
          <p>
            <Link to="/games">Show all games</Link>
          </p>
        )}
        <Pages query={query} count={result.pageCount} />
      </section>
    </main>
  );
}

function countText({ games, total, hasMoreThanTotal }: Route.ComponentProps["loaderData"]["result"]): string {
  if (total === 0) return "No game matches. Try fewer filters or another spelling.";
  if (games.length === 0) return "There is nothing on this page.";
  if (hasMoreThanTotal) return `More than ${COUNT_LIMIT.toLocaleString("en")} games`;
  return `${total.toLocaleString("en")} ${total === 1 ? "game" : "games"}`;
}

function FilterForm({ query, options }: { query: CatalogQuery; options: Route.ComponentProps["loaderData"]["options"] }) {
  return (
    <search>
      <Form action="/games" className="filter-form">
        <p>
          <label htmlFor="q">Name</label>
          <input id="q" type="search" name="q" defaultValue={query.text} maxLength={100} />
        </p>
        <Choice name="genre" label="Genre" value={query.genre} options={options.genres} />
        <Choice name="theme" label="Theme" value={query.theme} options={options.themes} />
        <Choice name="platform" label="Platform" value={query.platform} options={options.platforms} />
        <p>
          <label htmlFor="from">From year</label>
          <input id="from" type="number" name="from" min={1950} max={2100} defaultValue={query.from ?? ""} />
        </p>
        <p>
          <label htmlFor="to">To year</label>
          <input id="to" type="number" name="to" min={1950} max={2100} defaultValue={query.to ?? ""} />
        </p>
        <p>
          <label htmlFor="score">Score at least</label>
          <input
            id="score"
            type="number"
            name="score"
            min={1}
            max={100}
            defaultValue={query.score ?? ""}
            aria-describedby="score-note"
          />
          <small id="score-note">Only games that both critics and players have scored</small>
        </p>
        <p>
          <label htmlFor="sort">Order</label>
          <select id="sort" name="sort" defaultValue={query.sort}>
            {Object.entries(SORTS)
              .filter(([sort]) => sort !== "relevance" || query.text)
              .map(([sort, label]) => (
                <option key={sort} value={sort}>
                  {label}
                </option>
              ))}
          </select>
        </p>
        <p>
          <label>
            <input type="checkbox" name="erotic" value="1" defaultChecked={query.erotic} /> Include erotic games
          </label>
        </p>
        <button type="submit">Show games</button>
      </Form>
    </search>
  );
}

function Choice(props: { name: string; label: string; value: string | null; options: FilterOption[] }) {
  const { name, label, value, options } = props;
  return (
    <p>
      <label htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={value ?? ""}>
        <option value="">Any</option>
        {options.map((option) => (
          <option key={option.slug} value={option.slug}>
            {option.name} ({option.games.toLocaleString("en")})
          </option>
        ))}
      </select>
    </p>
  );
}

function Pages({ query, count }: { query: CatalogQuery; count: number }) {
  if (count < 2) return null;
  const to = (page: number) => catalogPath({ ...query, page });
  return (
    <nav aria-label="Pages" className="pages">
      {query.page > 1 && (
        <Link to={to(Math.min(query.page - 1, count))} rel="prev">
          Previous page
        </Link>
      )}
      <span>
        Page {query.page} of {count}
      </span>
      {query.page < count && (
        <Link to={to(query.page + 1)} rel="next">
          Next page
        </Link>
      )}
    </nav>
  );
}
