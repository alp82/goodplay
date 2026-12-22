import { heldTogether, withItsNumber } from "../wall/caption.ts";
import { hasOtherLetters, languageOf } from "../wall/letters.ts";

/**
 * A name in whatever script it has. It keeps to itself, or a year behind an
 * Arabic name would end up in the middle of it. In a `title` a word with a
 * hyphen may break, because large letters need the room.
 */
export function Name({ children, title = false }: { children: string; title?: boolean }) {
  return (
    <bdi lang={languageOf(children)} className={hasOtherLetters(children) ? "other-letters" : undefined}>
      {title ? withItsNumber(children) : heldTogether(children)}
    </bdi>
  );
}
