import { audience as a } from "../texts/public-lists";
import { SHARED_GAMES, filtered } from "../../core/lists.ts";
import { leaveToShare, takeTrip } from "./after-login";
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { ROOT } from "../../core/language.ts";
import { labels as t, sharing as s } from "../texts/custom-lists";
import { post } from "./ask";
import { flush, read } from "./sync";
import type { StudioState } from "./studio";

export default function Sharing({ state }: { state: StudioState }) {
  const { shelf, book } = state;
  const [trip] = useState(state.trip);
  const navigate = useNavigate();
  const dialog = useRef<HTMLDialogElement>(null);
  const account = shelf.owner,
    key = book.key;
  const row = shelf.rows.find((r) => r.key === key);
  const token = row?.link;
  const [status, set] = useState<"busy" | "failed" | "copied" | null>(() => (trip && account && !token && row?.share?.trip === trip ? "busy" : null));
  const reason = unavailable(book, !!token, !!row?.blocked);
  const url = location.origin + ROOT + "/shared-list/" + token;
  const change = useCallback(async () => {
    if (!account) return;
    set("busy");
    try {
      if (!token) await flush();
      const current = read(account).rows.find((r) => r.key === key);
      if (!token && current?.link) return set(null);
      if (!current || (!token && (current.pending || current.revision !== (row?.revision ?? 0) + (row?.pending ? 1 : 0)))) return set("failed");
      const result = await post({ discover: true, action: token ? "revoke" : "publish", account, key, revision: current.revision, token });
      await flush();
      const updated = read(account).rows.find((r) => r.key === key);
      set(result.ok && updated && (token ? !updated.link : updated.link) ? null : "failed");
    } catch {
      set("failed");
    }
  }, [account, key, row, token]);
  const started = useRef(false);
  useEffect(() => {
    if (!trip || !account || row?.share?.trip !== trip || started.current) return;
    started.current = true;
    dialog.current?.showModal();
    if (token) return;
    void flush()
      .then(async () => {
        if (await takeTrip(trip, account)) await change();
        else set(null);
      })
      .catch(() => set("failed"));
  }, [trip, account, row, token, change]);
  async function enter(path: string) {
    set("busy");
    try {
      const query = await leaveToShare(key, row?.pending?.stamp);
      if (query) return void navigate(path + query);
    } catch {
      // A refused local write must leave the guest on their list.
    }
    set("failed");
  }
  return (
    <>
      <button
        onClick={() => {
          set(null);
          dialog.current?.showModal();
        }}
      >
        {token ? s.live : s.share}
      </button>
      <dialog ref={dialog} aria-label={s.share}>
        <h2>{s.share}</h2>
        {reason ? (
          <p>{reason}</p>
        ) : (
          <>
            <p>{token && book.audience !== "public" ? s.warning : a.everyone}</p>
            {state.full && <p>{t.full}</p>}
            {token &&
              (row.pending ? (
                <output>{t.waiting}</output>
              ) : (
                <>
                  <input aria-label={s.live} value={url} readOnly onFocus={(e) => e.target.select()} />
                  <button
                    onClick={() =>
                      navigator.clipboard
                        ?.writeText(url)
                        .then(() => set("copied"))
                        .catch(() => dialog.current?.querySelector("input")?.select())
                    }
                  >
                    {status === "copied" ? s.copied : s.copy}
                  </button>
                </>
              ))}
            {account ? (
              <button disabled={status === "busy"} onClick={change}>
                {token ? s.stop : s.start}
              </button>
            ) : (
              <>
                <button className="primary" disabled={status === "busy"} onClick={() => void enter("/sign-in")}>
                  {s.login}
                </button>
                <button disabled={status === "busy"} onClick={() => void enter("/sign-up")}>
                  {s.signup}
                </button>
              </>
            )}
            {status === "failed" && <p role="alert">{s.failed}</p>}
          </>
        )}
        <button onClick={() => dialog.current?.close()}>{t.close}</button>
      </dialog>
    </>
  );
}

function unavailable(book: StudioState["book"], linked: boolean, blocked: boolean) {
  if (blocked) return s.blocked;
  if (linked) return null;
  if (!book.title.trim()) return a.need;
  if (filtered(book)) return a.restricted;
  return book.items.length > SHARED_GAMES ? t.tooMany : null;
}
