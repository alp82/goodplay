import { Component, type ReactNode, type RefObject } from "react";
import { type Before, readWall, rehang } from "../../crossing/wall.ts";

interface Props {
  root: RefObject<HTMLElement | null>;
  /** When this changes, other games hang here. */
  hungFor: string;
  /** Somebody goes back, and finds the page where they left it. */
  isBack: boolean;
  children: ReactNode;
}

/** So far down the first covers are out of sight, and whoever chose something else wants to see them. */
const READ_ON = 240;

/** Games in the same place, for something else that was asked for. Covers that stay travel to their new places. Only a class sees the page right before it changes. */
export class Hung extends Component<Props> {
  override getSnapshotBeforeUpdate(before: Props): Before | null {
    return before.hungFor === this.props.hungFor || !this.props.root.current ? null : readWall(this.props.root.current);
  }
  override componentDidUpdate(_props: Props, _state: unknown, before: Before | null) {
    if (!before || !this.props.root.current) return;
    if (!this.props.isBack && scrollY > READ_ON) scrollTo({ top: 0, behavior: "instant" });
    rehang(this.props.root.current, before);
  }
  override render() {
    return this.props.children;
  }
}
