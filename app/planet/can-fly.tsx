import { use } from "react";
import { Nonce } from "../policy.ts";

const SAYS_IT = 'if(window.WebGL2RenderingContext)document.documentElement.dataset.planet=""';
// Whoever comes from another page of ours has the script below without it being run.
if (typeof document !== "undefined" && "WebGL2RenderingContext" in window) document.documentElement.dataset.planet = "";

/** Says it before the first picture of the page. Without scripts or without a graphics card "All games" is a list. */
export function CanFly() {
  const nonce = use(Nonce);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SAYS_IT }} />;
}
