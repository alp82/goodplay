import { type RefObject, useLayoutEffect } from "react";

/** A long sentence takes more than one row. Then the line grows upwards, and what lies below it stays where it is. */
export function useLineHigh(line: RefObject<HTMLElement | null>): void {
  useLayoutEffect(() => {
    const element = line.current!;
    const page = element.parentElement;
    if (!page) return;
    const say = () => {
      const least = parseFloat(getComputedStyle(element).minHeight);
      if (element.offsetHeight > least + 1) page.style.setProperty("--line-high", `${element.offsetHeight}px`);
      else page.style.removeProperty("--line-high");
    };
    say();
    const watch = new ResizeObserver(say);
    watch.observe(element);
    return () => watch.disconnect();
  }, [line]);
}
