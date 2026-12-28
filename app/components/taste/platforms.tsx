import { useState } from "react";
import type { FilterOption } from "../../../core/catalog/overview.ts";
import { search as searchLabel } from "../../texts/frame.tsx";
import { anyPlatform } from "../../texts/line.ts";
import * as say from "../../texts/taste.tsx";
import { nameOf } from "../chosen.ts";
import { MAIN_PLATFORMS, placePanel } from "../filters";
import { Icon } from "../icons";

interface Props {
  id: string;
  platforms: FilterOption[];
  chosen: string[];
  choose: (next: string[]) => void;
}

/** Put checked platforms first on opening, then leave each row under the finger. */
export function Platforms({ id, platforms, chosen: saved, choose }: Props) {
  // A second click can arrive while the wall is still on its way to the new address.
  const [picked, setPicked] = useState<string[] | null>(null);
  const chosen = picked ?? saved;
  const change = (next: string[]) => {
    setPicked(next);
    choose(next);
  };
  const [list, setList] = useState<FilterOption[]>([]);
  const [search, setSearch] = useState("");
  const title = chosen.length > 1 ? say.platformCount(chosen.length) : nameOf(platforms, chosen[0] ?? null) || anyPlatform;
  const panel = id + "-panel";
  const open = () => {
    const rest = platforms.filter(({ slug }) => !chosen.includes(slug));
    const main = rest.toSorted((a, b) => b.games - a.games).slice(0, MAIN_PLATFORMS);
    setSearch("");
    setList([...platforms.filter(({ slug }) => chosen.includes(slug)), ...main, ...rest.filter((option) => !main.includes(option))]);
  };
  const matching = list.filter(({ name }) => name.toLowerCase().includes(search.trim().toLowerCase()));
  return (
    <>
      <button id={id} type="button" className="pill" data-active={chosen.length || undefined} popoverTarget={panel}>
        <span className="platform-name">{title}</span>
        <Icon name="down" />
      </button>
      <div id={panel} popover="auto" className="panel" onBeforeToggle={(event) => {
        if (event.newState === "open") {
          placePanel(event);
          open();
          event.currentTarget.querySelector(".platforms")?.scrollTo(0, 0);
        } else setPicked(null);
      }}>
        <div className="fields">
          <button type="button" className="setup-clear" onClick={() => change([])}>{say.clearPlatforms}</button>
          <input type="search" aria-label={say.findPlatform} placeholder={searchLabel} value={search} onChange={(event) => setSearch(event.currentTarget.value)}
            onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }} />
        </div>
        <div className="platforms" key={search}>
          {matching.map(({ slug, name }) => (
            <label key={slug} className="check">
              <input type="checkbox" value={slug} checked={chosen.includes(slug)} onChange={(event) => change(event.currentTarget.checked ? [...chosen, slug] : chosen.filter((other) => other !== slug))} />
              {name}
            </label>
          ))}
          {!matching.length && <p className="hint">{say.noPlatform}</p>}
        </div>
        <button type="button" className="button" popoverTarget={panel} popoverTargetAction="hide">{say.done}</button>
      </div>
    </>
  );
}
