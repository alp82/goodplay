import { useState } from "react";
import type { Step } from "../../taste/list.ts";
import { undo, useTaste } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import * as say from "../../texts/taste.tsx";
import * as stepSay from "../../texts/step.ts";

/** Takes the last answer back, and shows which one that is. */
export function TakeBack({ covers }: { covers: ReadonlyMap<number, string | null> }) {
  const { step, canUndo } = useTaste();
  const [last, setLast] = useState<Step | null>(step);
  if (step && step !== last) setLast(step);
  const { number, game, verdict, state, about } = last ?? {};
  const word = verdict ?? state;
  const cover = game ? covers.get(game) : null;
  return (
    <button type="button" className="take-back" onClick={undo} disabled={!canUndo} aria-label={word && about ? say.undoWhat(SAYS[word].text, about) : stepSay.undo} data-stop="">
      {word && (
        <span className="last" key={number} data-verdict={word}>
          {cover && <SmallCover imageId={cover} />}
          <span className="say-badge">
            <Icon name={SAYS[word].icon} />
          </span>
        </span>
      )}
      <Icon name="undo" />
    </button>
  );
}
