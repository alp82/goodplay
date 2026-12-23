import { useState } from "react";
import { forgetAnswers } from "../../taste/ask.ts";
import { forgetAll, useTaste } from "../../taste/store.ts";
import { clearTable } from "./start";

/** The way out: all that somebody has said is gone from their browser, and it was nowhere else. */
export function Forget({ onForgotten }: { onForgotten: () => void }) {
  const { form } = useTaste();
  const [sure, setSure] = useState(false);
  const count = form.games.length;
  if (count === 0 && Object.keys(form.traits).length === 0) return null;

  const forget = () => {
    setSure(false);
    forgetAll();
    forgetAnswers();
    clearTable();
    onForgotten();
  };
  if (!sure) {
    return (
      <p className="forget">
        <button type="button" className="link" onClick={() => setSure(true)} data-stop="">
          Forget everything
        </button>
      </p>
    );
  }
  return (
    <fieldset className="forget" aria-label="Forget everything?">
      <b>{count > 0 ? `Forget ${count === 1 ? "your game" : `all ${count.toLocaleString("en")} games`}?` : "Forget everything?"}</b>
      <button type="button" className="button" onClick={forget} data-stop="">
        Forget
      </button>
      <button type="button" className="button quiet" onClick={() => setSure(false)} data-stop="">
        Keep
      </button>
    </fieldset>
  );
}
