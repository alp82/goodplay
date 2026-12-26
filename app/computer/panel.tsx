import { useId, useLayoutEffect, useRef } from "react";
import { presets } from "../../core/computer/index.ts";
import { Field } from "./field";
import { Machine } from "./machine";
import { fields, preset } from "./parts.ts";
import { choose, useComputer } from "./store.ts";
import "./panel.css";

export default function Panel({ close }: { close: () => void }) {
  const pc = useComputer();
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.setAttribute("closedby", "any");
    dialog.current?.showModal();
  }, []);
  const finish = () => dialog.current?.close();
  return <dialog ref={dialog} className="pc-dialog" aria-labelledby={title} onClose={close}>
    <div className="pc-head"><h2 id={title}>Your computer</h2><button type="button" aria-label="Close" onClick={finish}>×</button></div>
    {presets.map(({ name }, kind) => <div key={name} className="pc-kind">
      <button type="button" aria-pressed={pc?.kind === kind} onClick={() => {
        if (pc?.kind !== kind) choose(preset(kind));
      }}>
        <Machine kind={kind} />
        {name}
      </button>
      {pc?.kind === kind && <div className="pc-parts">
        {fields.map((field, i) => <Field key={field} pc={pc} field={i} />)}
      </div>}
    </div>)}
    <output className="visually-hidden">{pc && pc.parts.join(", ")}</output>
    {pc && <div className="pc-actions">
      <button type="button" onClick={() => { choose(null); finish(); }}>Forget computer</button>
      <button type="button" onClick={finish}>Done</button>
    </div>}
  </dialog>;
}
