import { Icon } from "../components/icons";
import { kinds } from "./kinds.ts";
import { usePanel } from "./opens";
import { choose, useComputer } from "./store.ts";
import "./choice.css";

/** In the line. It comes with the page: as a part that comes later it was gone again until then, and a press on it was lost. */
export function ComputerChoice() {
  const pc = useComputer();
  const [open, panel] = usePanel();
  const name = pc ? kinds[pc.kind]! : "Computer";
  return <>
    <span className="line-slot" data-on={pc ? "" : undefined}>
      <button type="button" className="pc-open" aria-haspopup="dialog" aria-label={pc ? "Change computer, " + name : undefined} onClick={open}>{name}</button>
      {pc && <button type="button" className="line-close" aria-label={`Without ${name}`} onClick={() => choose(null)}><Icon name="close" /></button>}
    </span>
    {panel}
  </>;
}
