import { Component } from "react";

/** What a page still wants to look at before another one takes its place. */
export const beforeLeaving = new Set<() => void>();

/**
 * Tells pages that they go while they still look as they did. When one is
 * taken away its stylesheet has gone already, and a cover that is measured then
 * is as wide as the window.
 */
export class Leaving extends Component<{ from: string }> {
  override getSnapshotBeforeUpdate({ from }: { from: string }): null {
    if (from !== this.props.from) for (const looks of beforeLeaving) looks();
    return null;
  }
  /** React wants it beside the other one. */
  override componentDidUpdate(): void {}
  override render(): null {
    return null;
  }
}
