import { audience as a } from "../texts/public-lists";
import { data, Link, useLocation, useNavigate } from "react-router";
import { useState, useRef } from "react";
import { post } from "../lists/ask";
import { publicList } from "../../core/accounts/index.ts";
import { sql } from "../database.server";
import { inOwnTitles } from "../titles.server";
import { PageHead } from "../components/page-head";
import { labels as t, sharing as s } from "../texts/custom-lists";
import { Presentation } from "../lists/presentation";
import { sharedRevision } from "../share/address.server";
import type { Route } from "./+types/shared-list";

export const headers = () => ({ "Cache-Control": "no-store", "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" });
export async function loader({ params, context }: Route.LoaderArgs) {
  const found = await publicList(sql, params.token);
  if (!found) throw data(null, { status: 404, headers: headers() });
  context.set(sharedRevision, String(found.revision));
  const cards = await sql<{ id: number; slug: string; name: string; releaseYear: number | null; coverImageId: string | null }[]>`
 select game_id as id,slug,name,release_year as "releaseYear",case when not erotic then cover_image_id end as "coverImageId"
 from catalog where game_id=any(${found.book.items.map((i) => i.id)}::int[])`;
  return data({ book: found.book, discovered: found.discovered, cards: await inOwnTitles([...cards]) }, { headers: headers() });
}
function Report({ token }: { token: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [status, set] = useState<"busy" | "sent" | "failed" | null>(null);
  async function send() {
    set("busy");
    try {
      const r = await post({ token }, "/report-list");
      set(r.ok ? "sent" : "failed");
    } catch {
      set("failed");
    }
  }
  return (
    <>
      <button onClick={() => dialog.current?.showModal()}>{s.report}</button>
      <dialog ref={dialog} aria-label={s.report}>
        {status === "sent" ? (
          <output>{s.reported}</output>
        ) : (
          <>
            <p>{s.confirm}</p>
            <button onClick={send} disabled={status === "busy"}>
              {s.report}
            </button>
            {status === "failed" && <p role="alert">{s.problem}</p>}
          </>
        )}
        <button onClick={() => dialog.current?.close()}>{t.close}</button>
      </dialog>
    </>
  );
}
const noop = () => {};
export default function Shared({ loaderData: { book, cards, discovered }, params }: Route.ComponentProps) {
  const navigate = useNavigate();
  const gallery = useLocation().state?.gallery;
  const spot = useLocation().state?.spot;
  const [plain, set] = useState(!!spot?.plain);
  const byId = new Map(cards.map((g) => [g.id, g]));
  const games = book.items.map((g) => ({ ...(byId.get(g.id) ?? { name: "…", slug: "", releaseYear: null, coverImageId: null }), ...g }));
  return (
    <main className="lp" id="content" data-public-list={discovered ? params.token : undefined}>
      <PageHead title={book.title.trim() || s.fallback} path={null} />
      <div className="studio visitor">
        <div className="tools">
          {gallery && <button onClick={() => void navigate(-1)}>‹ {a.back}</button>}
          <button aria-pressed={plain} onClick={() => set(!plain)}>
            {plain ? (t.names[book.design] ?? t.names[1]) : t.plain}
          </button>
          <span />
          <Link to="/lists" state={{ source: "copy", copy: book }}>
            {s.duplicate}
          </Link>
          <Link className="primary" to="/lists" state={{ source: "new" }}>
            {s.own}
          </Link>
        </div>
        <Presentation
          spot={spot}
          plain={plain}
          picture={false}
          games={games}
          book={{ ...book, key: params.token }}
          edit={noop}
          change={noop}
          patch={noop}
        />
        <Report token={params.token} />
      </div>
    </main>
  );
}
