import { lazy, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import { presets } from "../../core/computer/index.ts";
import Estimate from "./estimate";
import { preset, type Choice } from "./parts.ts";
import "./choice.css";

const Panel = lazy(() => import("./panel"));

export default function Button({ game, fixed, pc }: { game?: number; fixed?: boolean; pc: Choice | null }) {
  const [open, show] = useState(false);
  const own = pc && preset(pc.kind).parts.some((name, i) => pc.parts[i] !== name);
  const name = pc ? own ? "My computer" : presets[pc.kind]!.name : "Computer";
  const button = (text?: string) => (
    <button type="button" className={game ? "pc-game" : "pc-open"} aria-haspopup="dialog" data-picked={!!pc || undefined}
      aria-label={pc && !game ? "Change computer, " + name : undefined} onClick={() => show(true)}>
      <svg viewBox="0 0 24 24" width="21" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
        <rect x="2" y="4" width="20" height="14" rx="2" /><path d="M12 18v3m-5 0h10" />
      </svg>
      {text ? <span>On your computer · <strong>{text}</strong></span> : fixed ? "Computer" : name}
    </button>
  );
  return <>
    {game && pc ? <Estimate game={game} pc={pc}>{button}</Estimate> : button()}
    {open && createPortal(<Suspense fallback={null}><Panel close={() => show(false)} /></Suspense>, document.body)}
  </>;
}
