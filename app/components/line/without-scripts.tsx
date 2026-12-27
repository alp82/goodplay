import type { FilterOption, FilterOptions } from "../../../core/catalog/overview.ts";
import { AGES, ageText, type CatalogQuery, PLAY_MENU, type Sort } from "../../../core/catalog/query.ts";
import * as say from "../../texts/lists.ts";
import * as lineSay from "../../texts/line.ts";
import { inDigits } from "../../../core/language.ts";

/** The same choices as lists of the browser, for whoever has no scripts. */
export default function WithoutScripts({ query, options, orders }: { query: CatalogQuery; options: FilterOptions; orders: [sort: Sort, name: string][] }) {
  const plays = Object.entries(PLAY_MENU).map(([slug, [name]]) => ({ slug, name, games: options.plays?.[slug as keyof typeof PLAY_MENU] ?? 0 }));
  return (
    <div className="line-plain">
      <Select name="play" label={lineSay.withWhom} any={lineSay.alone} list={plays} chosen={query.play} />
      <Select name="age" label={lineSay.age} any={lineSay.anyAge} list={AGES.map((age) => ({ slug: String(age), name: ageText(age) }))} chosen={query.age === null ? null : String(query.age)} />
      <Select name="platform" label={lineSay.platform} any={lineSay.anyPlatform} list={options.platforms} chosen={query.platform} />
      <Select name="genre" label={lineSay.genre} any={lineSay.anyGenre} list={options.genres} chosen={query.genre} />
      <Select name="theme" label={lineSay.theme} any={lineSay.anyTheme} list={options.themes} chosen={query.theme} />
      {([["from", lineSay.fromYear, 1950, 2100], ["to", lineSay.toYear, 1950, 2100], ["score", lineSay.scoreAtLeast, 1, 100]] as const).map(([name, label, min, max]) => (
        <label key={name}>
          {label} <input type="number" name={name} min={min} max={max} defaultValue={query[name] ?? ""} />
        </label>
      ))}
      <label>
        {say.order}{" "}
        <select name="sort" defaultValue={query.sort}>
          {orders.map(([sort, label]) => <option key={sort} value={sort}>{label}</option>)}
        </select>
      </label>
      <label>
        <input type="checkbox" name="erotic" value="1" defaultChecked={query.erotic} /> {lineSay.includeErotic}
      </label>
      {query.perhaps && <input type="hidden" name="perhaps" value="1" />}
      <button type="submit" className="button">{say.showGames}</button>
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
        {list.map(({ slug, name: option, games }) => <option key={slug} value={slug}>{games === undefined ? option : `${option} (${inDigits(games)})`}</option>)}
      </select>
    </label>
  );
}
