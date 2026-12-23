import { useLocation, useNavigate } from "react-router";
import { clearStep } from "./store.ts";

/**
 * What somebody asked before they were sent to `/for-you` to name games they
 * love: whether a game is for them, or a search for their taste. It lies in the
 * history and not in the address, so a link to that page is the same for everybody.
 */
export interface CameFrom {
  back: { to: string; says: string };
}

/** Whoever was asked for games on the way to something else gets there with it. */
export function useWayBack(): { says: string; go: () => void } | null {
  const navigate = useNavigate();
  const back = (useLocation().state as CameFrom | null)?.back;
  if (!back) return null;
  return {
    says: back.says,
    go: () => {
      clearStep();
      void navigate(back.to);
    },
  };
}
