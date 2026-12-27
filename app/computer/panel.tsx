import { useId, useLayoutEffect, useRef, useState } from "react";
import { forget, partsApart } from "./apart.ts";
import { Field } from "./field";
import { Machine } from "./machine";
import { kinds } from "./kinds.ts";
import { fields, press } from "./parts.ts";
import { choose, useComputer } from "./store.ts";
import "./panel.css";
import * as say from "../texts/computer.ts";
import { close as closeIt } from "../texts/lists.ts";

export default function Panel({ close }: { close: () => void }) {
  const pc = useComputer();
  const [apart] = useState(partsApart);
  const own = pc ? pc.own : apart;
  const title = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    dialog.current?.setAttribute("closedby", "any");
    dialog.current?.showModal();
  }, []);
  const finish = () => dialog.current?.close();
  return <dialog ref={dialog} className="pc-dialog" aria-labelledby={title} onClose={close}>
    <div className="pc-head"><h2 id={title}>{say.yours}</h2><button type="button" aria-label={closeIt} onClick={finish}>×</button></div>
    {kinds.map((name, kind) => <div key={name} className="pc-kind">
      <button type="button" aria-pressed={pc?.kind === kind} onClick={() => {
        if (pc?.kind !== kind) choose(press(kind, pc, own));
      }}>
        <Machine kind={kind} />
        {name}
      </button>
    </div>)}
    {pc && <div className="pc-parts">
      {fields.map((field, i) => <Field key={field} pc={pc} field={i} />)}
    </div>}
    <output className="visually-hidden">{pc && [kinds[pc.kind], ...pc.parts].join(", ")}</output>
    {!!(pc || own) && <div className="pc-actions">
      <button type="button" onClick={() => { forget(); finish(); }}>{say.forget}</button>
      <button type="button" onClick={finish}>{say.done}</button>
    </div>}
  </dialog>;
}
