import { useState } from "react";
import { coverAddress } from "../components/cover";
import type { Game, Book, Entry } from "./model";
export function Art({ g }: { g: Pick<Game, "coverImageId" | "name"> }) {
  const [bad, fail] = useState("");
  return g.coverImageId && g.coverImageId !== bad ? (
    <img loading="lazy" decoding="async" draggable={false} src={coverAddress(g.coverImageId)} alt={g.name} onError={() => fail(g.coverImageId ?? "")} />
  ) : (
    <span className="blank">{g.name}</span>
  );
}
export interface Props {
  games: Game[];
  book: Book;
  change: (patch: Partial<Book>) => void;
  patch: (id: number, p: Partial<Entry>) => void;
  picture: boolean;
  edit: (on: boolean) => void;
  shared?: boolean;
}
export function Caption({ g }: { g: Game }) {
  return (
    <div className="lp-caption" aria-live="polite">
      <strong>{g.name}</strong>
      <small>{g.releaseYear}</small>
      {g.note && <p>{g.note}</p>}
    </div>
  );
}
