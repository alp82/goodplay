import { useId, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { fields, groupsFor, preset, readChoice, type Choice } from "./parts.ts";
import { follow, reveal } from "./placement.ts";
import { choose } from "./store.ts";

interface Menu {
  groups: Map<string, string[]>;
  id: string;
  current: string;
  active?: string;
  pick: (name: string) => void;
}

// The input owns focus and aria-activedescendant, including when a mouse picks a row.
function Options({ groups, id, current, active, pick }: Menu) {
  let index = 0;
  const rows = (items: string[]) => items.map((name) => (
    // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
    <button type="button" key={name} id={id + "-" + index++} role="option" tabIndex={-1}
      aria-selected={current === name} data-active={active === name || undefined}
      onMouseDown={(e) => e.preventDefault()} onClick={() => pick(name)}>
      {name.replace(/^NVIDIA /, "")}
      {current === name && <span aria-hidden="true">✓</span>}
    </button>
  ));
  const memory = groups.get("");
  if (memory) return rows(memory);
  // A listbox contains named ARIA groups of options. A fieldset groups form controls.
  // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role
  return [...groups].map(([family, items], i) => <div key={family} role="group" aria-labelledby={id + "-group" + i}>
    <div className="pc-family" id={id + "-group" + i}>{family}</div>
    {rows(items)}
  </div>);
}

export function Field({ pc, field }: { pc: Choice; field: number }) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [query, type] = useState<string | null>(null);
  const [at, highlight] = useState(0);
  const groups = useMemo(() => groupsFor(field, query ?? ""), [field, query]);
  const names = [...groups.values()].flat();
  const current = pc.parts[field]!;
  const original = preset(pc.kind).parts[field]!;
  const expanded = query !== null;
  const open = () => {
    type("");
    highlight(Math.max(0, names.indexOf(current)));
  };
  const pick = (name: string) => {
    const parts = pc.parts.with(field, name);
    const choice = readChoice({ kind: pc.kind, parts });
    if (choice) choose(choice);
    type(null);
  };
  useLayoutEffect(() => {
    if (expanded) return follow(input.current!, list.current!);
  }, [expanded]);
  useLayoutEffect(() => {
    if (expanded) reveal(list.current!, false);
  });

  const keys = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing || !["Escape", "Enter", "ArrowDown", "ArrowUp"].includes(e.key)) return;
    if (!expanded && e.key === "Escape") return;
    e.preventDefault();
    e.stopPropagation();
    if (!expanded) open();
    else if (e.key === "Escape") type(null);
    else if (e.key === "Enter") {
      if (names[at]) pick(names[at]);
    } else if (names.length) highlight((at + (e.key === "ArrowDown" ? 1 : -1) + names.length) % names.length);
  };

  return <div className="pc-part">
    <label htmlFor={id}>{fields[field]}{current !== original && <span> · Yours</span>}</label>
    <div className="pc-input">
      <input id={id} ref={input} role="combobox" autoComplete="off" spellCheck={false} aria-autocomplete="list"
        aria-expanded={expanded} aria-controls={id + "-list"} aria-activedescendant={expanded && names[at] ? id + "-" + at : undefined}
        value={query ?? current} placeholder={current}
        onFocus={open} onClick={() => { if (!expanded) open(); }}
        onChange={(e) => { type(e.target.value); highlight(0); }}
        onBlur={() => type(null)} onKeyDown={keys} />
      {current !== original ? <button type="button" aria-label={"Restore " + original} onClick={() => pick(original)}>↶</button> :
        <svg width="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><path d={expanded ? "M4 13l6-6 6 6" : "M4 7l6 6 6-6"} /></svg>}
    </div>
    {/* oxlint-disable-next-line jsx-a11y/prefer-tag-over-role */}
    <div popover="manual" className="pc-options" ref={list} id={id + "-list"} role="listbox" aria-label={fields[field]}>
      {expanded && <Options {...{ groups, id, current, pick }} active={names[at]} />}
      {expanded && !names.length && <output>No match</output>}
    </div>
  </div>;
}
