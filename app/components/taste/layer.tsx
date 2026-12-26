import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router";
import { hearHands } from "../../corners/hands.ts";
import { heldNow, letGo } from "../../corners/held.ts";
import { isTyping } from "../../corners/typing.ts";
import { clearStep, ownerOf, ownList, undo, useTaste } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import { Icon } from "../icons";
import { Name } from "../name";

/** How long the note about the last step stays. */
const NOTE_STAYS = 6000;

/** What all pages share about somebody's own games: who hears the hands on the covers, and the note about what they did. */
export function TasteLayer() {
  const { pathname } = useLocation();
  const { link } = useTaste();
  useEffect(hearHands, []);
  return (
    <>
      <LetsGo key={pathname} />
      <Note key={ownerOf(link)} />
    </>
  );
}
/** With a page the signs that are open on it go too. */
function LetsGo() {
  useEffect(() => letGo, []);
  return null;
}

/** Says what just happened, and takes it back. Ctrl+Z does the same. */
function Note() {
  const { step, canUndo, lost } = useTaste();
  /** The page of the last step. On another one, Ctrl+Z is about that page again. */
  const recent = useRef<string | null>(null);
  useEffect(() => {
    if (step) recent.current = canUndo ? `${location.pathname}${location.search}` : null;
  }, [step, canUndo]);
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== "z" || !(event.ctrlKey || event.metaKey) || event.shiftKey || event.altKey || recent.current !== `${location.pathname}${location.search}`) return;
      if (isTyping(event.target) && (event.target as HTMLInputElement).value !== "") return;
      event.preventDefault();
      // Finding by feel has steps of its own to take back, and this one was later.
      event.stopImmediatePropagation();
      undo();
    };
    addEventListener("keydown", press, true);
    return () => removeEventListener("keydown", press, true);
  }, []);

  const note = useRef<HTMLDivElement>(null);
  /** What it said last, so that it doesn't go empty while it fades. */
  const [shown, setShown] = useState(step);
  if (step && step !== shown) setShown(step);
  const number = step?.number;
  useLayoutEffect(() => {
    if (number !== undefined) staysOff(note.current!);
  }, [number]);
  useEffect(() => {
    if (number === undefined) return;
    let left = NOTE_STAYS;
    let last = performance.now();
    // It waits as long as somebody points at it, stands on it, or looks at another tab.
    const timer = setInterval(() => {
      const now = performance.now();
      if (!document.hidden && !note.current?.matches(":hover, :focus-within")) left -= now - last;
      last = now;
      if (left <= 0) clearStep();
    }, 200);
    return () => clearInterval(timer);
  }, [number]);

  return (
    <div className="taste-note" ref={note} data-shown={step ? "" : undefined} data-whole={(shown && (shown.about === null || lost)) || undefined} inert={!step}>
      <output>
        {shown && <Says key={shown.number} step={shown} isLost={lost} />}
      </output>
      {shown && !shown.undone && (canUndo || !step) && (
        <button type="button" onClick={() => ownList.undo(shown.number)}>
          <Icon name="undo" />
          Undo
        </button>
      )}
      {shown?.toSteam && (
        <Link to="/for-you?show=rated" onClick={clearStep}>
          See why
        </Link>
      )}
      {shown?.signIn && (
        <Link to="/sign-in" onClick={clearStep}>
          Sign in
        </Link>
      )}
    </div>
  );
}

/** The note stands at the foot of the window. Where somebody has just pressed a sign there, it would lie on the next one, so it stands at the top. */
function staysOff(note: HTMLElement): void {
  note.removeAttribute("data-high");
  const signs = heldNow()?.box.querySelector(".corners-open")?.getBoundingClientRect();
  if (!signs) return;
  const { left, right, top, bottom } = note.getBoundingClientRect();
  const highest = signs.bottom - signs.height * ROWS;
  if (signs.left < right && signs.right > left && signs.bottom > top && highest < bottom) note.setAttribute("data-high", "");
}
/** So many rows of signs can stand above each other, with the word above them. */
const ROWS = 4;

function Says({ step: { says, about, verdict, state }, isLost }: { step: NonNullable<ReturnType<typeof useTaste>["step"]>; isLost: boolean }) {
  const word = verdict ?? state;
  return (
    <span className="note-says" data-verdict={word ?? undefined}>
      {word && <Icon name={SAYS[word].icon} />}
      <span>
        <b>{says}</b>
        {about && (
          <>
            {": "}
            <Name>{about}</Name>
          </>
        )}
        {isLost && <small>Gone when you close this page</small>}
      </span>
    </span>
  );
}
