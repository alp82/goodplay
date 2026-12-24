import type { Answered } from "../../taste/ask.ts";

/** Says what didn't arrive, and asks once more. */
export function Failed({ answer, children }: { answer: Answered<unknown>; children: string }) {
  return (
    answer.failed && (
      <p className="taste-failed" role="alert">
        {children} didn’t arrive.{" "}
        <button type="button" className="link" onClick={answer.again}>
          Try again
        </button>
      </p>
    )
  );
}
