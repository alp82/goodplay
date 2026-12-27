import type { FocusEventHandler } from "react";
import type { Answered } from "../../taste/ask.ts";
import * as say from "../../texts/steam.tsx";
import { tryAgain } from "../../texts/frame.tsx";

/** Says what didn't arrive, and asks once more. */
export function Failed({ answer, children, onBlur }: { onBlur?: FocusEventHandler<HTMLButtonElement>; answer: Pick<Answered<unknown>, "failed" | "again">; children: string }) {
  return (
    answer.failed && (
      <p className="taste-failed" role="alert">
        {say.notArrived(children)}
        <button type="button" className="link" onBlur={onBlur} onMouseDown={(event) => event.preventDefault()} onClick={answer.again}>
          {tryAgain}
        </button>
      </p>
    )
  );
}
