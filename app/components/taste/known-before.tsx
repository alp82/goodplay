import { use } from "react";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { Nonce } from "../../policy.ts";

export const SKIPPED = "goodplay.setup";

/** Three loved games open their own wall, and anything else that they said stands above the start. The server's page has neither. */
const MARK = `try{var s=localStorage,c=document.documentElement.dataset.catalog,g=JSON.parse(s.getItem("goodplay.taste"+c)||'{"games":[]}').games,l=g.filter(function(g){return g.verdict==="loved"}).length,t=s.getItem("goodplay.states"+c);if((g.length||s.getItem("${SKIPPED}")||s.getItem("goodplay.steam"+c))&&!new URLSearchParams(location.search).has("setup"))document.currentScript.parentElement.dataset.setupClosed="";if(l>=${ENOUGH_LOVED}||l<g.length||t&&JSON.parse(t).states.length)document.currentScript.parentElement.dataset.known=""}catch(e){}`;

/**
 * Marks what it stands in with `data-known` before the page is shown, when
 * it will look different for somebody. Only their browser can tell, and the
 * page must neither flash nor jump once it does.
 */
export function KnownBefore() {
  const nonce = use(Nonce);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: MARK }} />;
}
