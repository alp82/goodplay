import { readyToPublish } from "../../core/lists.ts";
import { audience as t } from "../texts/public-lists";
import type { StudioState } from "./studio";

export function Earlier({ state }: { state: StudioState }) {
  const { books, write, shelf } = state;
  const old = books.filter((b) => !b.audience);
  if (!old.length || !shelf.owner) return null;
  const linked = new Set(shelf.rows.filter((r) => r.link).map((r) => r.key));
  const eligible = old.filter((b) => readyToPublish(b) && !shelf.rows.find((r) => r.key === b.key)?.blocked);
  function decide(key?: string) {
    write(
      books.map((b) => {
        if (b.audience || (key && key !== b.key)) return b;
        return { ...b, audience: key !== undefined && eligible.includes(b) ? "public" : linked.has(b.key) ? "link" : "private" };
      }),
    );
  }
  return (
    <div className="prior">
      <h2>{t.earlier}</h2>
      <p>{t.explain}</p>
      <div>
        {eligible.map((b) => (
          <div key={b.key}>
            <bdi>{b.title}</bdi>
            <button onClick={() => decide(b.key)}>{t.publish}</button>
          </div>
        ))}
      </div>
      {!!eligible.length && (
        <button className="primary" onClick={() => decide("")}>
          {t.all} ({eligible.length})
        </button>
      )}{" "}
      <button onClick={() => decide()}>{t.keep}</button>
    </div>
  );
}
