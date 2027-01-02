import { useState } from "react";
import { coverAddress } from "../components/cover";
import type { Game, Book, Entry } from "./model";
export function Art({ g, large }: { large?: boolean; g: Pick<Game, "coverImageId" | "name"> }) {
  const [bad, fail] = useState("");
  return g.coverImageId && g.coverImageId !== bad ? (
    <img
      loading="lazy"
      decoding="async"
      draggable={false}
      src={coverAddress(g.coverImageId)}
      srcSet={large ? coverAddress(g.coverImageId) + " 264w, " + coverAddress(g.coverImageId, "cover_big_2x") + " 528w" : undefined}
      sizes={large ? "(max-width:620px) 46vw, min(28vw,31svh)" : undefined}
      alt={g.name}
      onError={() => fail(g.coverImageId ?? "")}
    />
  ) : (
    <span className="blank">{g.name}</span>
  );
}
export type Lane = (index: number, label?: React.ReactNode) => React.ReactNode;
export interface Props {
  renderTiers?: (lane: Lane, selecting: boolean) => React.ReactNode;
  games: Game[];
  book: Book;
  change: (patch: Partial<Book>) => void;
  patch: (id: number, p: Partial<Entry>) => void;
  picture: boolean;
  edit: (on: boolean) => void;
  editing?: boolean;
  spot?: import("./poster").Spot | undefined;
  selected?: number | undefined;
  dragging?: number | undefined;
  move?: (id: number, to: number, strip?: boolean) => void;
}
export function Caption({ g }: { g: Game }) {
  return (
    <div className="lp-caption" aria-live="polite">
      <strong>{g.name}</strong>
      <small>{g.releaseYear}</small>
    </div>
  );
}
