// Three computer choosers on /top-games and /games. Switch with ?variant=A, B or C.
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { words } from "./hint.ts";
import { useLocation, useNavigate } from "react-router";
import { choices, fields, quick, type Hint } from "./stand-in.ts";
import { ask, choose, useComputer, type Computer } from "./store.ts";
import "./prototype.css";

let rememberedVariant = "A";
const variants = ["A", "B", "C"];
const names = ["Quick pick", "Pictures", "Side panel"];
const changed = (pc: Computer, i: number) => pc.parts[i] !== quick[pc.kind]!.parts[i];

function Switcher({ at }: { at: number }) {
  const navigate = useNavigate();
  const location = useLocation();
  const move = (by: number) => {
    const params = new URLSearchParams(location.search);
    params.set("variant", variants[(at + by + variants.length) % variants.length]!);
    void navigate({ search: params.toString() }, { replace: true, preventScrollReset: true });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || document.querySelector("dialog[open]")) return;
      if (e.target !== document.body && !(e.target as Element).closest(".pc-switch")) return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") move(e.key === "ArrowLeft" ? -1 : 1);
    };
    addEventListener("keydown", key);
    return () => removeEventListener("keydown", key);
  });
  return <div className="pc-switch">
    <button type="button" aria-label="Previous variant" onClick={() => move(-1)}>‹</button>
    <span aria-live="polite">{variants[at]} · {names[at]}</span>
    <button type="button" aria-label="Next variant" onClick={() => move(1)}>›</button>
  </div>;
}

function Screen() {
  return <svg viewBox="0 0 24 24" width="21" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
    <rect x="2" y="4" width="20" height="14" rx="2" /><path d="M12 18v3m-5 0h10" />
  </svg>;
}

function Machine({ kind }: { kind: number }) {
  const id = useId();
  return <svg viewBox="0 0 160 96" aria-hidden="true" className="pc-machine">
    <defs>
      <linearGradient id={id} x2=".7" y2="1">
        <stop stopColor="currentColor" stopOpacity=".85" /><stop offset="1" stopColor="#2b2139" />
      </linearGradient>
    </defs>
    <g fill="#19151f" stroke="currentColor" strokeWidth="2" strokeLinejoin="round">
      <path d="M8 85h144" opacity=".25" />
      <g transform={["translate(26 23) scale(.9)", "translate(14 4) scale(1.1)", "translate(3 14)", "translate(0 5) scale(1.05)"][kind]}>
        {kind !== 0 && <path d="M54 50v17l-15 4h42l-15-4V50z" />}
        <rect x="4" y="6" width="112" height="60" rx="4" />
        <rect x="9" y="11" width="102" height="50" rx="1" stroke="none" fill={`url(#${id})`} />
        <path d="M9 49l28-22 35 25 21-14 18 10v13H9" fill="#21192e" opacity=".6" stroke="none" />
        <path d="M9 58l30-13 13 6 25-18 34 22v6H9" stroke="none" />
        <circle cx="69" cy="24" r="6" fill="currentColor" stroke="none" />
        {kind === 0 && <path d="M4 66h112l7 4H-3z" fill="currentColor" />}
      </g>
      {kind > 1 && <g transform={kind === 2 ? "translate(121 29)" : "translate(119 4) scale(1.32 1.45)"}>
        <rect width="29" height="55" rx="3" />
        {[16, 38].map((y) => <g key={y}><circle cx="14.5" cy={y} r="9" /><circle cx="14.5" cy={y} r="4" fill="currentColor" opacity=".45" /></g>)}
      </g>}
    </g>
  </svg>;
}

const simple = (text: string) => text.toLowerCase().replace(/[^a-z0-9]/g, "");
function Part({ pc, i }: { pc: Computer; i: number }) {
  const id = useId();
  const [text, type] = useState<string | null>(null);
  const [at, highlight] = useState(0);
  const list = choices(i).filter((name) => simple(name).includes(simple(text ?? "")));
  const pick = (name: string) => {
    choose({ ...pc, parts: pc.parts.map((old, n) => n === i ? name : old) });
    type(null);
  };
  const own = changed(pc, i);
  return <div className="pc-part" data-own={own || undefined}>
    <label htmlFor={id}>{fields[i]}{own && <span> · Yours</span>}</label>
    <div>
      <input id={id} role="combobox" autoComplete="off" spellCheck={false} aria-autocomplete="list"
        aria-expanded={text !== null} aria-controls={id + "-list"} aria-activedescendant={text !== null && list[at] ? id + "-" + at : undefined}
        value={text ?? pc.parts[i]} placeholder={pc.parts[i]}
        onFocus={(e) => {
          type(""); highlight(0);
          const input = e.currentTarget;
          requestAnimationFrame(() => input.scrollIntoView({ block: "nearest" }));
        }} onClick={() => { if (text === null) { type(""); highlight(0); } }}
        onChange={(e) => { type(e.target.value); highlight(0); }}
        onBlur={() => type(null)}
        onKeyDown={(e) => {
          if (e.key === "Escape" && text !== null) {
            e.preventDefault();
            e.stopPropagation();
            type(null);
          }
          if (e.key === "Enter" && text !== null) {
            e.preventDefault();
            if (list[at]) pick(list[at]);
          }
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            const next = text === null || !list.length ? 0 : (at + (e.key === "ArrowDown" ? 1 : -1) + list.length) % list.length;
            if (text === null) type("");
            highlight(next);
            requestAnimationFrame(() => document.getElementById(id + "-" + next)?.scrollIntoView({ block: "nearest" }));
          }
        }} />
      {own ? <button type="button" aria-label={"Restore " + quick[pc.kind]!.parts[i]} onClick={() => pick(quick[pc.kind]!.parts[i]!)}>↶</button> :
        <svg width="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden="true"><path d="M3 17l1-5L15 1l4 4L8 16zM12 4l4 4" /></svg>}
    </div>
    {/* An editable combobox keeps focus in its input while the active descendant moves. */}
    {/* oxlint-disable jsx-a11y/prefer-tag-over-role */}
    <div id={id + "-list"} role="listbox" aria-label={fields[i]} hidden={text === null}>
      {text !== null && list.map((name, n) => <button type="button" tabIndex={-1} key={name} id={id + "-" + n} role="option" aria-selected={at === n}
        onMouseDown={(e) => e.preventDefault()} onClick={() => pick(name)}>{name}</button>)}
    </div>
    {/* oxlint-enable jsx-a11y/prefer-tag-over-role */}
    {text !== null && !list.length && <output>No match</output>}
  </div>;
}

function Parts({ pc }: { pc: Computer }) {
  return <div className="pc-parts">
    {fields.map((field, i) => <Part key={field} pc={pc} i={i} />)}
  </div>;
}

function Picker({ variant, close }: { variant: string; close: () => void }) {
  const pc = useComputer();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.setAttribute("closedby", "any");
    dialog.current?.showModal();
    const fit = () => {
      const area = window.visualViewport;
      if (!area || !dialog.current) return;
      dialog.current.style.maxHeight = Math.min(innerHeight * (variant === "C" ? 1 : .92), area.height - 16) + "px";
      const field = document.activeElement;
      if (field instanceof HTMLInputElement) field.scrollIntoView({ block: "center" });
    };
    window.visualViewport?.addEventListener("resize", fit);
    return () => window.visualViewport?.removeEventListener("resize", fit);
  }, [variant]);
  const finish = () => dialog.current?.close();
  return <dialog ref={dialog} className={"pc-dialog pc-" + variant} aria-labelledby={title} onClose={close}>
    <div className="pc-inside">
      <div className="pc-head"><h2 id={title}>Your computer</h2><button type="button" aria-label="Close" onClick={finish}>×</button></div>
      <div className="pc-kinds">
        {quick.map(({ name, parts }, kind) => <div key={name}>
          <button type="button" aria-pressed={pc?.kind === kind} onClick={() => {
            if (pc?.kind !== kind) choose({ kind, parts });
          }}>
            {variant !== "A" && <Machine kind={kind} />}
            <span>{name}</span>
          </button>
          {variant === "C" && pc?.kind === kind && <Parts pc={pc} />}
        </div>)}
      </div>
      {pc && variant !== "C" && <Parts key={pc.kind} pc={pc} />}
      <output className="visually-hidden">{pc && pc.parts.join(", ")}</output>
      {pc && <div className="pc-actions">
        <button type="button" onClick={() => { choose(null); finish(); }}>Forget computer</button>
        <button type="button" onClick={finish}>Done</button>
      </div>}
    </div>
  </dialog>;
}

export default function ComputerChoice({ game }: { game?: number }) {
  const pc = useComputer();
  const [open, show] = useState(false);
  const [result, answer] = useState<{ pc: Computer; hint: Hint }>();
  const hint = result?.pc === pc ? result?.hint ?? null : null;
  const { search } = useLocation();
  const selected = new URLSearchParams(search).get("variant");
  const variant = selected ?? rememberedVariant;
  useEffect(() => {
    if (selected) rememberedVariant = selected;
  }, [selected]);
  const at = Math.max(0, variants.indexOf(variant));
  useEffect(() => {
    if (!game || !pc) return;
    const controller = new AbortController();
    void ask<Hint>("/game?id=" + game, pc, controller.signal).then((value) => answer({ pc, hint: value })).catch(() => {});
    return () => controller.abort();
  }, [pc, game]);
  if (game && !pc) return null;
  const name = pc ? pc.parts.some((_, i) => changed(pc, i)) ? "My computer" : quick[pc.kind]!.name : "Computer";
  return <>
    <button type="button" className={game ? "pc-game" : "pc-open"} aria-haspopup="dialog" data-picked={!!pc || undefined}
      aria-label={pc ? "Change computer, " + name + (game ? ", " + words(hint) : "") : "Computer"} onClick={() => show(true)}>
      <Screen /> {game ? <span>On your computer · <strong>{words(hint)}</strong></span> : name}
    </button>
    {open && createPortal(<Picker variant={variants[at]!} close={() => show(false)} />, document.body)}
    {import.meta.env.DEV && !game && <Switcher at={at} />}
  </>;
}
