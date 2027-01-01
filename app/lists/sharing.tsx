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

type Publication = Pick<StudioState, "shelf" | "book" | "trip" | "full">;
function usePublication(state: Publication) {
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
  const [withdraw, confirm] = useState(false);
  function open(closeLink = false) {
    set(null);
    confirm(closeLink);
    dialog.current?.showModal();
  }
  return { token, status, open, change, dialog, withdraw, reason, account, row, url, set, enter };
}
export default function Sharing({ state, compact = false }: { state: Publication; compact?: boolean }) {
  const { token, status, open, change, dialog, withdraw, reason, account, row, url, set, enter } = usePublication(state);
  return (
    <>
      {token && !compact && <button onClick={() => open()}>{s.share}</button>}
      {token ? (
        <button className="withdraw" onClick={() => open(true)}>
          {s.stop}
        </button>
      ) : (
        <button
          className="publish"
          disabled={status === "busy"}
          onClick={() => {
            if (!account || reason) open();
            else void change();
          }}
        >
          {a.publish}
        </button>
      )}
      {status === "failed" && <output>{s.failed}</output>}
      <dialog ref={dialog} aria-label={withdraw ? s.stop : token ? s.share : a.publish}>
        <h2>{withdraw ? s.stop : token ? s.share : a.publish}</h2>
        {withdraw ? (
          <>
            <p>{a.undoLink}</p>
            <button
              className="primary"
              disabled={status === "busy" || !token}
              onClick={async () => {
                await change();
                dialog.current?.close();
              }}
            >
              {s.stop}
            </button>
          </>
        ) : (
          <>
            {reason ? (
              <p>{reason}</p>
            ) : (
              <>
                {!token && <p>{a.everyone}</p>}
                {state.full && <p>{t.full}</p>}
                {token && <Address url={url} pending={!!row?.pending} copied={status === "copied"} mark={() => set("copied")} />}
                {!account && (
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
  if (!book.items.length || !book.title.trim()) return a.need;
  if (filtered(book)) return a.restricted;
  return book.items.length > SHARED_GAMES ? t.tooMany : null;
}

function Address({ url, pending, copied, mark }: { url: string; pending: boolean; copied: boolean; mark: () => void }) {
  const field = useRef<HTMLInputElement>(null);
  if (pending) return <output>{t.waiting}</output>;
  return (
    <>
      <input ref={field} aria-label={s.live} value={url} readOnly onFocus={(e) => e.target.select()} />
      <button
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(url);
            mark();
          } catch {
            field.current?.select();
          }
        }}
      >
        {copied ? s.copied : s.copy}
      </button>
    </>
  );
}
