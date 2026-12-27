import { type ComponentType, lazy, type ReactNode, Suspense, useState } from "react";
import { createPortal } from "react-dom";
import "./opens.css";

/** Without its files a press opens nothing. */
const Panel = lazy((): Promise<{ default: ComponentType<{ close: () => void }> }> => import("./panel").catch(() => ({ default: () => null })));

/** What opens the panel in which somebody chooses a computer, and the panel. */
export function usePanel(): [open: () => void, panel: ReactNode] {
  const [isOpen, show] = useState(false);
  return [() => show(true), isOpen && createPortal(<Suspense fallback={null}><Panel close={() => show(false)} /></Suspense>, document.body)];
}
