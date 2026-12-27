import { presets } from "../../core/computer/index.ts";
import { Icon } from "../components/icons";
import { usePanel } from "./opens";
import { type Choice, preset } from "./parts.ts";
import { choose } from "./store.ts";

export default function InLine({ pc }: { pc: Choice | null }) {
  const [open, panel] = usePanel();
  const own = pc && preset(pc.kind).parts.some((name, i) => pc.parts[i] !== name);
  const name = pc ? own ? "My computer" : presets[pc.kind]!.name : "Computer";
  return <>
    <span className="line-slot" data-on={pc ? "" : undefined}>
      <button type="button" className="pc-open" aria-haspopup="dialog" aria-label={pc ? "Change computer, " + name : undefined} onClick={open}>{name}</button>
      {pc && <button type="button" className="line-close" aria-label={`Without ${name}`} onClick={() => choose(null)}><Icon name="close" /></button>}
    </span>
    {panel}
  </>;
}
