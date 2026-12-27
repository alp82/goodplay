import { Icon } from "../components/icons";
import { usePanel } from "./opens";
import { type Choice, kinds } from "./parts.ts";
import { choose } from "./store.ts";

export default function InLine({ pc }: { pc: Choice | null }) {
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
