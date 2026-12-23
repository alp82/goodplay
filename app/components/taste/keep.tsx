import { type ChangeEvent, useRef, useState } from "react";
import { readForm } from "../../../core/taste/verdicts.ts";
import { forgetAnswers } from "../../taste/ask.ts";
import { addForm, forgetAll, useTaste } from "../../taste/store.ts";
import { clearTable } from "./start";

/** What happens with somebody's games, in one sentence. */
export const STAYS_YOURS = "What you say about games stays in this browser: a page sends the list along when it needs an answer, and Goodplay keeps nothing of it.";

const [FILE_NAME, MOST_BYTES] = ["my-taste.goodplay.json", 4_000_000];

/** Their own games as a file, back from a file, or gone. */
export function KeepIt({ onForgotten }: { onForgotten: () => void }) {
  const { form } = useTaste();
  const file = useRef<HTMLInputElement>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [sure, setSure] = useState(false);
  const count = form.games.length;
  const nothing = count === 0 && Object.keys(form.traits).length === 0;

  const save = () => {
    const address = URL.createObjectURL(new Blob([`${JSON.stringify(form, null, 1)}\n`], { type: "application/json" }));
    const link = Object.assign(document.createElement("a"), { href: address, download: FILE_NAME });
    link.click();
    // Some browsers read it only after the click is over.
    setTimeout(() => URL.revokeObjectURL(address), 10_000);
  };
  const open = async (event: ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const chosen = input.files?.[0];
    if (!chosen) return;
    const found = chosen.size > MOST_BYTES ? null : readForm(parse(await chosen.text()));
    // The same file can be chosen again.
    input.value = "";
    setProblem(found ? null : `${chosen.name} isn’t a list of games that Goodplay has saved.`);
    if (found) addForm(found);
  };
  const forget = () => {
    setSure(false);
    forgetAll();
    forgetAnswers();
    clearTable();
    onForgotten();
  };

  return (
    <section className="keep">
      <h2>It stays yours</h2>
      <p>{STAYS_YOURS}</p>
      {sure ? (
        <fieldset className="keep-buttons" aria-label="Forget everything?">
          <p>
            <b>
              Forget {count.toLocaleString("en")} {count === 1 ? "game" : "games"} and everything learned from them?
            </b>
          </p>
          <button type="button" className="button" onClick={forget} data-stop="">
            Yes, forget it all
          </button>
          <button type="button" className="button quiet" onClick={() => setSure(false)} data-stop="">
            No, keep it
          </button>
        </fieldset>
      ) : (
        <div className="keep-buttons">
          <button type="button" className="button quiet" onClick={save} disabled={nothing} data-stop="">
            Save as a file
          </button>
          <button type="button" className="button quiet" onClick={() => file.current!.click()} data-stop="">
            Open a file
          </button>
          <button type="button" className="button quiet" onClick={() => setSure(true)} disabled={nothing} data-stop="">
            Forget everything
          </button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={open} />
        </div>
      )}
      {problem && (
        <p className="taste-failed" role="alert">
          {problem}
        </p>
      )}
    </section>
  );
}

function parse(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}
