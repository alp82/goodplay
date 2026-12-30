import { identified, MAX_TIERS } from "../../core/lists.ts";
import { labels as t } from "../texts/custom-lists";
import type { StudioState } from "./studio";

export function Tiers({ state }: { state: StudioState }) {
  const { book, change, remember } = state;
  const groups = book.groups.map(identified);
  function add() {
    const defaults = ["S+", "SS", "SSS", "SSS+"];
    const name = defaults.find((n) => !groups.some((g) => g.name === n)) ?? t.group + " " + (groups.length + 1);
    const colour = ["#ffb9cf", "#f5d477", "#a3dfec", "#bfb3ff"][defaults.indexOf(name)] ?? "#dabdfb";
    groups.unshift({ id: crypto.randomUUID(), name, colour });
    change({ groups, items: book.items.map((g) => (g.tier < 0 ? g : { ...g, tier: g.tier + 1 })) });
  }
  function remove(at: number) {
    const members = book.items.filter((g) => g.tier === at).map((g) => g.id);
    remember({ key: book.key, at, group: groups[at]!, members });
    groups.splice(at, 1);
    change({ groups, items: book.items.map((g) => ({ ...g, tier: g.tier === at ? -1 : g.tier > at ? g.tier - 1 : g.tier })) });
  }
  return (
    <details className="groups">
      <summary>
        {t.tiers} <span>{groups.length}</span>
      </summary>
      <button disabled={groups.length >= MAX_TIERS} onClick={add}>
        + {t.addTier}
      </button>
      {groups.map((g, i) => {
        function set(p: Partial<typeof g>) {
          change({ groups: groups.map((v, j) => (i === j ? { ...v, ...p } : v)) });
        }
        return (
          <div key={g.id}>
            <input type="color" aria-label={t.colour + " " + g.name} value={g.colour} onChange={(e) => set({ colour: e.target.value })} />
            <input maxLength={24} aria-label={t.group + " " + (i + 1)} value={g.name} onChange={(e) => set({ name: e.target.value })} />
            <button disabled={groups.length === 1} aria-label={t.remove + " " + t.group + " " + g.name} onClick={() => remove(i)}>
              ×
            </button>
          </div>
        );
      })}
    </details>
  );
}
