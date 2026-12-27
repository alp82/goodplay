import { Icon } from "../components/icons";
import { kinds } from "./kinds.ts";
import { usePanel } from "./opens";
import { choose, useComputer } from "./store.ts";
import "./choice.css";
import * as say from "../texts/computer.ts";
import { without } from "../texts/lists.ts";

/** In the line. It comes with the page: as a part that comes later it was gone again until then, and a press on it was lost. */
export function ComputerChoice() {
  const pc = useComputer();
  const [open, panel] = usePanel();
  const name = pc ? kinds[pc.kind]! : say.computer;
  return <>
    <span className="line-slot" data-on={pc ? "" : undefined}>
      <button type="button" className="pc-open" aria-haspopup="dialog" aria-label={pc ? say.change(name) : undefined} onClick={open}>{name}</button>
      {pc && <button type="button" className="line-close" aria-label={without(name)} onClick={() => choose(null)}><Icon name="close" /></button>}
    </span>
    {panel}
  </>;
}
