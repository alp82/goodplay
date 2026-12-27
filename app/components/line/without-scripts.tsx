import type { FilterOption, FilterOptions } from "../../../core/catalog/overview.ts";
import { AGES, ageText, type CatalogQuery, PLAY_MENU, type Sort } from "../../../core/catalog/query.ts";

/** The same choices as lists of the browser, for whoever has no scripts. */
export default function WithoutScripts({ query, options, orders }: { query: CatalogQuery; options: FilterOptions; orders: [sort: Sort, name: string][] }) {
  const plays = Object.entries(PLAY_MENU).map(([slug, [name]]) => ({ slug, name, games: options.plays?.[slug as keyof typeof PLAY_MENU] ?? 0 }));
  return (
    <div className="line-plain">
      <Select name="play" label="With whom" any="Alone or together" list={plays} chosen={query.play} />
      <Select name="age" label="Age" any="Any age" list={AGES.map((age) => ({ slug: String(age), name: ageText(age) }))} chosen={query.age === null ? null : String(query.age)} />
      <Select name="platform" label="Platform" any="Any platform" list={options.platforms} chosen={query.platform} />
      <Select name="genre" label="Genre" any="Any genre" list={options.genres} chosen={query.genre} />
      <Select name="theme" label="Theme" any="Any theme" list={options.themes} chosen={query.theme} />
      {([["from", "From year", 1950, 2100], ["to", "To year", 1950, 2100], ["score", "Score at least", 1, 100]] as const).map(([name, label, min, max]) => (
        <label key={name}>
          {label} <input type="number" name={name} min={min} max={max} defaultValue={query[name] ?? ""} />
        </label>
      ))}
      <label>
        Order{" "}
        <select name="sort" defaultValue={query.sort}>
          {orders.map(([sort, label]) => <option key={sort} value={sort}>{label}</option>)}
        </select>
      </label>
      <label>
        <input type="checkbox" name="erotic" value="1" defaultChecked={query.erotic} /> Include erotic games
      </label>
      {query.perhaps && <input type="hidden" name="perhaps" value="1" />}
      <button type="submit" className="button">Show games</button>
    </div>
  );
}

function Select({ name, label, any, list, chosen }: { name: string; label: string; any: string; list: (Omit<FilterOption, "games"> & { games?: number })[]; chosen: string | null }) {
  return (
    <label>
      {label}{" "}
      <select name={name} defaultValue={chosen ?? ""}>
        <option value="">{any}</option>
        {chosen !== null && !list.some(({ slug }) => slug === chosen) && <option value={chosen}>{chosen}</option>}
        {list.map(({ slug, name: option, games }) => <option key={slug} value={slug}>{games === undefined ? option : `${option} (${games.toLocaleString("en")})`}</option>)}
      </select>
    </label>
  );
}
