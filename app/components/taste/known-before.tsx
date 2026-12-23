import { use } from "react";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { Nonce } from "../../policy.ts";

const MARK = `try{var f=JSON.parse(localStorage.getItem("goodplay.taste"));if(f.games.filter(function(g){return g.verdict==="loved"}).length>=${ENOUGH_LOVED})document.currentScript.parentElement.dataset.known=""}catch(e){}`;

/**
 * Marks what it stands in with `data-known` before the page is shown, when
 * GoodPlay knows enough about somebody. Only their browser can tell, and the
 * page must neither flash nor jump once it does.
 */
export function KnownBefore() {
  const nonce = use(Nonce);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: MARK }} />;
}
