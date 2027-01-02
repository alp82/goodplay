import type { Lane } from "./art";
import { useState } from "react";
import { identified, MAX_TIERS } from "../../core/lists.ts";
import { labels as t } from "../texts/custom-lists";
import type { StudioState } from "./studio";
import { useDrag, type Drag } from "./reorder";

export function Tiers({ state, lane, selecting }: { state: StudioState; lane: Lane; selecting: boolean }) {
  const { book, change, remember } = state;
  const groups = book.groups.map(identified);
  const [drag, preview] = useState<Drag<string> | null>(null);
  function reorder(id: string, to: number) {
    const from = groups.findIndex((g) => g.id === id);
    const next = groups.slice();
    if (from >= 0 && to >= 0 && to < groups.length) next.splice(to, 0, next.splice(from, 1)[0]!);
    return next;
  }
  function apply(next: typeof groups) {
    const positions = groups.map((g) => next.findIndex((v) => v.id === g.id));
    change({ groups: next, items: book.items.map((g) => ({ ...g, tier: positions[g.tier] ?? -1 })) });
  }
  function move(id: string, to: number) {
    if (groups[to] && groups[to]?.id !== id) apply(reorder(id, to));
  }
  const visible = drag ? reorder(drag.id, drag.to) : groups;
  const { rows, begin, handlers, active } = useDrag({ key: book.key, order: visible.map((g) => g.id).join(), drag, preview, move });
  function add(top: boolean) {
    if (groups.length >= MAX_TIERS) return;
    const defaults = top ? ["S+", "SS", "SSS", "SSS+"] : ["F−", "F−−", "G", "H"];
    const name = defaults.find((n) => !groups.some((g) => g.name === n)) ?? t.group + " " + (groups.length + 1);
    const colour = (top ? ["#ffb9cf", "#f5d477", "#a3dfec"] : ["#a4abba", "#91bfca", "#b7addc"])[defaults.indexOf(name)] ?? "#dabdfb";
    const tier = { id: crypto.randomUUID(), name, colour };
    apply(top ? [tier, ...groups] : [...groups, tier]);
  }
  function plus(top: boolean) {
    const label = top ? t.above : t.below;
    return (
      <button className="add-tier" disabled={groups.length >= MAX_TIERS} title={label} aria-label={label} onClick={() => add(top)}>
        +
      </button>
    );
  }
  function remove(at: number) {
    const members = book.items.filter((g) => g.tier === at).map((g) => g.id);
    remember({ key: book.key, at, group: groups[at]!, members });
    apply(groups.filter((_, i) => i !== at));
  }
  return (
    <>
      {plus(true)}
      <ol ref={rows} className="groups" {...handlers}>
        {visible.map((g, i) => {
          function set(p: Partial<typeof g>) {
            change({ groups: groups.map((v) => (g.id === v.id ? { ...v, ...p } : v)) });
          }
          return (
            <li key={g.id} className={active === g.id ? "target" : ""}>
              {lane(
                groups.findIndex((tier) => tier.id === g.id),
                selecting ? undefined : (
                  <span className="letter editable" data-long={g.name.length > 2 || undefined}>
                    <span aria-hidden="true">{g.name || "…"}</span>
                    <input
                      data-empty={!g.name.trim() || undefined}
                      maxLength={24}
                      aria-label={t.group + " " + (i + 1)}
                      value={g.name}
                      onFocus={(e) => e.currentTarget.select()}
                      onChange={(e) => set({ name: e.target.value })}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.nativeEvent.isComposing) e.currentTarget.blur();
                      }}
                    />
                    <span className="tier-tools">
                      <input type="color" aria-label={t.colour + " " + g.name} value={g.colour} onChange={(e) => set({ colour: e.target.value })} />
                      <button
                        onMouseDown={(e) => e.preventDefault()}
                        disabled={groups.length === 1}
                        aria-label={t.remove + " " + t.group + " " + g.name}
                        onClick={() => remove(i)}
                      >
                        ×
                      </button>
                    </span>
                  </span>
                ),
              )}
              <button
                className="grip"
                aria-label={t.move + " " + t.group + " " + g.name}
                onPointerDown={(e) => begin(e, g.id, i)}
                onKeyDown={(e) => {
                  if (e.key === "ArrowUp" || e.key === "ArrowDown") {
                    e.preventDefault();
                    move(g.id, i + (e.key === "ArrowUp" ? -1 : 1));
                  }
                }}
              />
            </li>
          );
        })}
      </ol>
      {plus(false)}
    </>
  );
}
