import { type FocusEvent, type MouseEvent, type PointerEvent, type ReactNode, useEffect, useState } from "react";
import { Icon } from "../icons";
import { useLate } from "../late.ts";
import "../../line.css";
import * as say from "../../texts/lists.ts";

/** A slot whose panel is in `panels.tsx`. */
export type Kind = "kind" | "platform" | "years" | "play" | "age" | "score";

const bringPanels = () => import("./panels");
/** What the panels hold comes when somebody goes near them. */
export function usePanel() {
  const { Part: Panel, bring } = useLate(bringPanels);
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
  onOpen: () => void;
  onClose?: () => void;
  children: (close: () => void) => ReactNode;
}

/** One word of the line. It opens a panel, and says afterwards what was chosen there. */
export function Slot({ kind, name, chosen, isTooMuch, onLetGo, onOpen, onClose, children }: SlotProps) {
  const [isOpen, setOpen] = useState(false);
  const id = `line-${kind}`;

  useEffect(() => {
    if (!isOpen) return;
    const panel = document.getElementById(id);
    if (!panel) return;
    const resize = () => place(panel);
    addEventListener("resize", resize);
    return () => removeEventListener("resize", resize);
  }, [id, isOpen]);
  /** A row that is pushed aside on a phone leaves what Tab reaches half out of sight. */
  const show = ({ currentTarget }: FocusEvent<HTMLElement>) => currentTarget.scrollIntoView({ block: "nearest", inline: "nearest" });
  const held = isOpen && children(() => document.getElementById(id)?.hidePopover());
  /** What didn't come is asked for again. Nobody sees that the empty panel is open, so a press that closed it would do nothing. */
  const press = (event: MouseEvent) => {
    if (!isOpen || held) return;
    event.preventDefault();
    onOpen();
  };
  return (
    <span className="line-slot" data-on={chosen ? "" : undefined} data-gone={isTooMuch || undefined}>
      <button type="button" popoverTarget={id} aria-expanded={isOpen} onClick={press} onFocus={show} aria-label={chosen ? `${name}: ${chosen}` : name}>
        {chosen || name}
      </button>
      <section id={id} popover="auto" className="line-panel" data-kind={kind} aria-label={name} onBeforeToggle={({ currentTarget, newState }) => newState === "open" && place(currentTarget)} onToggle={({ newState }) => {
        setOpen(newState === "open");
        if (newState === "open") onOpen();
        else onClose?.();
      }} onPointerLeave={({ pointerType }: PointerEvent) => pointerType === "mouse" && onClose?.()}>
        {held}
      </section>
      {onLetGo && (
        <button type="button" className="line-close" aria-label={say.without(chosen)} onClick={onLetGo}>
          <Icon name="close" />
        </button>
      )}
    </span>
  );
}

function place(currentTarget: HTMLElement) {
  const line = currentTarget.closest(".line");
  if (!line) return;
  const { right, top, bottom } = line.getBoundingClientRect();
  const below = innerHeight - bottom;
  // It opens to the side with more room.
  const up = top > below ? 1 : 0;
  // Where the line stays in the window while the page goes by, its panel stays with it.
  const isFixed = getComputedStyle(line).position === "fixed";
  currentTarget.style.cssText = `${isFixed ? "position:fixed;" : ""}--right:${document.documentElement.clientWidth - right}px;--top:${(isFixed ? 0 : scrollY) + (up ? top : bottom)}px;--up:${up};--room:${up ? top : below}px`;
}
