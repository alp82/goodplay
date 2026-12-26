import { type ComponentType, useCallback, useState } from "react";

/**
 * A part of the page that comes only when somebody needs it, with its styles. Null until then.
 * When it doesn't come the page goes on without it, and the next `bring` asks again: `lazy` would
 * end the whole page and never ask again. Give it nothing but the import: Vite moves a `then` that
 * stands right behind one to the program alone, and what that catches says nothing about the styles.
 * `bring` says whether it came.
 */
export function useLate<Props>(load: () => Promise<{ default: ComponentType<Props> }>) {
  const [Part, setPart] = useState<ComponentType<Props> | null>(null);
  const bring = useCallback(() => load().then((module) => (setPart(() => module.default), true), () => false), [load]);
  return { Part, bring };
}
