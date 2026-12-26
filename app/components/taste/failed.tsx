import type { FocusEventHandler } from "react";
import type { Answered } from "../../taste/ask.ts";

/** Says what didn't arrive, and asks once more. */
export function Failed({ answer, children, onBlur }: { onBlur?: FocusEventHandler<HTMLButtonElement>; answer: Pick<Answered<unknown>, "failed" | "again">; children: string }) {
  return (
    answer.failed && (
      <p className="taste-failed" role="alert">
        {children} didn’t arrive.{" "}
        <button type="button" className="link" onBlur={onBlur} onMouseDown={(event) => event.preventDefault()} onClick={answer.again}>
          Try again
        </button>
      </p>
    )
  );
}
