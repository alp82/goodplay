import { use } from "react";
import { Nonce } from "../policy.ts";

const GOES_UP = 'if("planet" in document.documentElement.dataset&&scrollY<1)document.querySelector(".planet-list").scrollIntoView({behavior:"instant"})';

/** Whoever opens the link of a search sees what it finds, from the first picture on. Stands right behind the list. */
export function UpAtOnce() {
  const nonce = use(Nonce);
  return <script nonce={nonce} suppressHydrationWarning dangerouslySetInnerHTML={{ __html: GOES_UP }} />;
}
