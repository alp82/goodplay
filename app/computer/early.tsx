import { use, useState } from "react";
import { Nonce } from "../policy.ts";

/** Milliseconds after which the page shows itself as the server made it, whatever keeps the answer. No answer takes longer. */
const LONGEST = 8_000;
/** Runs before the page is drawn. The server can't know that this browser has a computer, so its page is for everybody. */
const SCRIPT = `try{if(localStorage.getItem("goodplay.computer")){let d=document.documentElement;d.dataset.pc="";setTimeout(()=>delete d.dataset.pc,${LONGEST})}}catch{}`;
/** A page that a browser makes by itself knows from the beginning which computer there is. */
const isServed = () => typeof document === "undefined" || document.querySelector("script[data-early]") !== null;

/** Keeps back what the server sent for no computer, until there are games for the one that was chosen before. Only a page that comes from the server has it. */
export function Early() {
  const nonce = use(Nonce);
  const [isHere] = useState(isServed);
  return isHere && <script data-early="" nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: SCRIPT }} />;
}
