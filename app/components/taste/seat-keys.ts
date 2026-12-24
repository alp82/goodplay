import { type RefObject, useEffect, useRef } from "react";
import type { Table } from "../../taste/table.ts";
import { moveByKey } from "../../wall/navigate.ts";

/** The arrow keys go from cover to cover. When the one with the keyboard on it leaves, the next one on its seat gets it. */
export function useSeatKeys(list: RefObject<HTMLUListElement | null>, { places }: Table) {
  /** The seat where the keyboard was when its game left. */
  const goesOn = useRef<number | null>(null);
  useEffect(() => {
    const at = goesOn.current;
    // While the next game is on its way there is nothing to stand on.
    if (at === null || !places[at] || document.activeElement !== document.body) return;
    goesOn.current = null;
    list.current!.children[at]!.querySelector<HTMLElement>(".tile")?.focus({ preventScroll: true });
  }, [list, places]);
  useEffect(() => {
    const around = list.current!;
    const listen = (event: KeyboardEvent) => {
      const at = [...around.children].findIndex((place) => place.contains(document.activeElement));
      if (at >= 0) goesOn.current = at;
      moveByKey(event, around);
    };
    const point = () => void (goesOn.current = null);
    around.addEventListener("keydown", listen);
    addEventListener("pointerdown", point);
    return () => {
      around.removeEventListener("keydown", listen);
      removeEventListener("pointerdown", point);
    };
  }, [list]);
}
