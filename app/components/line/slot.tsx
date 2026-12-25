import { type FocusEvent, type PointerEvent, type ReactNode, type ToggleEvent, useCallback, useState } from "react";
import { Icon } from "../icons";
import type PanelType from "./panels";
import "../../line.css";

/** A slot whose panel is in `panels.tsx`. */
export type Kind = "kind" | "platform" | "years" | "play" | "score";

/** What the panels hold comes when somebody goes near them. */
export function usePanel() {
  const [Panel, setPanel] = useState<typeof PanelType | null>(null);
  const bring = useCallback(() => void import("./panels").then((module) => setPanel(() => module.default), () => {}), []);
  return { Panel, bring };
}

interface SlotProps {
  kind: Kind | "words";
  name: string;
  /** What was chosen or typed, in words. */
  chosen: string;
  /** Without it there would be games. */
  isTooMuch: boolean;
  onLetGo: (() => void) | null;
  onClose?: () => void;
  children: (close: () => void) => ReactNode;
}

/** One word of the line. It opens a panel, and says afterwards what was chosen there. */
export function Slot({ kind, name, chosen, isTooMuch, onLetGo, onClose, children }: SlotProps) {
  const [isOpen, setOpen] = useState(false);
  const id = `line-${kind}`;
  const place = ({ currentTarget, newState }: ToggleEvent<HTMLElement>) => {
    if (newState !== "open") return;
    const line = currentTarget.closest(".line");
    if (!line) return;
    const { right, top, bottom } = line.getBoundingClientRect();
    const below = innerHeight - bottom;
    // It opens to the side with more room.
    const up = top > below ? 1 : 0;
    // Where the line stays in the window while the page goes by, its panel stays with it.
    const isFixed = getComputedStyle(line).position === "fixed";
    currentTarget.style.cssText = `${isFixed ? "position:fixed;" : ""}--right:${document.documentElement.clientWidth - right}px;--top:${(isFixed ? 0 : scrollY) + (up ? top : bottom)}px;--up:${up};--room:${up ? top : below}px`;
  };
  /** A row that is pushed aside on a phone leaves what Tab reaches half out of sight. */
  const show = ({ currentTarget }: FocusEvent<HTMLElement>) => currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
  return (
    <span className="line-slot" data-on={chosen ? "" : undefined} data-gone={isTooMuch || undefined}>
      <button type="button" popoverTarget={id} aria-expanded={isOpen} onFocus={show} aria-label={chosen ? `${name}: ${chosen}` : name}>
        {chosen || name}
      </button>
      <section id={id} popover="auto" className="line-panel" data-kind={kind} aria-label={name} onBeforeToggle={place} onToggle={({ newState }) => {
        setOpen(newState === "open");
        if (newState !== "open") onClose?.();
      }} onPointerLeave={({ pointerType }: PointerEvent) => pointerType === "mouse" && onClose?.()}>
        {isOpen && children(() => document.getElementById(id)?.hidePopover())}
      </section>
      {onLetGo && (
        <button type="button" className="line-close" aria-label={`Without ${chosen}`} onClick={onLetGo}>
          <Icon name="close" />
        </button>
      )}
    </span>
  );
}
