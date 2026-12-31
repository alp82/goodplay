import { createPortal } from "react-dom";
import { useEffect, lazy, Suspense, useState } from "react";
import { useLocation } from "react-router";
import { again } from "../components/again.ts";

const Browse = lazy(again(() => import("./browse")));
export function OnGame({ id }: { id: number }) {
  const [target, set] = useState<Element>();
  const { state } = useLocation();
  useEffect(() => {
    const element = document
      .querySelector('[data-say-page="' + id + '"]')
      ?.closest("main")
      ?.querySelector(".game-about");
    if (!element) return;
    if (state?.gallery) {
      queueMicrotask(() => set(element));
      return;
    }
    const watcher = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          queueMicrotask(() => set(element));
          watcher.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [id, state]);
  return target
    ? createPortal(
        <Suspense>
          <Browse id={id} />
        </Suspense>,
        target,
      )
    : null;
}
