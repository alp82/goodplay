import { ownList } from "../taste/store";
import { read, store } from "./sync";

// The return address has a random trip number. Which list it means and the
// edit approved by the guest stay with that list, in this browser alone.
export function leaveToShare(key: string, stamp: string | undefined) {
  return ownList.turn(() => {
    const link = ownList.state.link;
    if ((link && link.is !== "ended") || !ownList.current(link)) return;
    const shelf = read(null);
    const row = shelf.rows.find((item) => item.key === key);
    if (!row?.pending || row.pending.stamp !== stamp) return;
    const trip = crypto.randomUUID();
    row.share = { trip, stamp, until: Date.now() + 30 * 60_000 };
    store(shelf);
    history.replaceState({ ...history.state, usr: { list: key, cancel: trip } }, "");
    return "?" + new URLSearchParams({ to: "/lists?share=" + trip });
  });
}

// A mail link can bring the original tab and the tab that opened it here
// together. Only one can take the permission, even if the request fails.
export async function takeTrip(trip: string, owner: string | null) {
  return ownList.turn(() => {
    const link = ownList.state.link;
    if (!ownList.current(link) || (link?.is === "in" ? link.account : null) !== owner) return false;
    const shelf = read(owner);
    const row = shelf.rows.find((item) => item.share?.trip === trip);
    if (!row?.share || row.share.state) return false;
    const allowed = !!owner && row.revision === 1 && !row.pending && row.share.until > Date.now();
    row.share.state = allowed ? "used" : "cancelled";
    store(shelf);
    return allowed;
  });
}
