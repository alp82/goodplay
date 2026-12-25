import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router";
import { VERDICTS } from "../../../core/taste/verdicts.ts";
import { clearStep, sayOf, undo, useTaste } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { askAbout, type Sayable, SayButtons, useAskedAbout } from "./say";

/** Somebody who only crosses a cover with the mouse wants to see it, not its buttons. */
const RESTS = 60;
/** How long the note about the last step stays. */
const NOTE_STAYS = 6000;

/** Everything about somebody's own games that lies over the pages: the buttons on a cover, the sheet on a phone and the note about what they did. */
export function TasteLayer() {
  return (
    <>
      <OnCover />
      <Sheet />
      <Note />
    </>
  );
}

/** A cover that somebody points at or stands on with the keyboard. */
interface Held {
  brick: HTMLElement;
  game: Sayable;
  by: "mouse" | "keys";
}

function gameOn(brick: HTMLElement): Sayable {
  return { id: Number(brick.dataset.game), name: brick.querySelector<HTMLElement>(".game-name")?.title ?? "" };
}

const brickOf = (target: EventTarget | null) => (target instanceof Element ? target.closest<HTMLElement>(".brick[data-game]:not([inert], [data-mute])") : null);
const isTyping = (target: EventTarget | null) => target instanceof HTMLElement && (target.isContentEditable || target.matches("input:not([type=range], [type=checkbox], [type=radio]), textarea, select"));

/**
 * The four buttons along the lower edge of a cover. There is one set for all
 * covers, and it goes to the one that somebody points at. With the keyboard on
 * a cover, the numbers 1 to 4 say the same.
 */
function OnCover() {
  const [held, setHeld] = useState<Held | null>(null);
  const latest = useRef<Held | null>(null);

  useEffect(() => {
    let wait: ReturnType<typeof setTimeout>;
    const hold = (next: Held | null) => {
      latest.current = next;
      setHeld(next);
    };
    /** Its cover may be gone by now, with the page that it was on. */
    const holds = () => (latest.current?.brick.isConnected ? latest.current : null);
    /** Where the mouse was last, or nothing as long as it hasn't moved on this page. */
    let at = "";
    const placeOf = ({ clientX, clientY }: PointerEvent) => `${clientX} ${clientY}`;
    const move = (event: PointerEvent) => void (at = placeOf(event));
    const point = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
      // Something changed below a mouse that lies still. The keyboard keeps its cover.
      if (holds()?.by === "keys" && (!at || placeOf(event) === at)) return;
      const brick = brickOf(event.target);
      clearTimeout(wait);
      if (brick === (holds()?.brick ?? null)) return;
      const show = () => hold(brick && { brick, game: gameOn(brick), by: "mouse" });
      // From one cover to the next there is nothing to wait for.
      if (brick && holds()) show();
      else wait = setTimeout(show, RESTS);
    };
    const leave = () => {
      clearTimeout(wait);
      if (holds()?.by === "mouse") hold(null);
    };
    const focus = (event: FocusEvent) => {
      const tile = event.target instanceof Element && event.target.matches(".tile:focus-visible") ? event.target : null;
      const brick = brickOf(tile);
      const now = holds();
      if (brick) {
        // Whatever the mouse was about to do came before this.
        clearTimeout(wait);
        hold({ brick, game: gameOn(brick), by: "keys" });
      } else if (now?.by === "keys" && !now.brick.contains(event.target as Node)) hold(null);
    };
    const press = (event: KeyboardEvent) => {
      const verdict = VERDICTS[Number(event.key) - 1];
      if (!verdict || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || document.querySelector("dialog[open]")) return;
      const own = document.querySelector<HTMLElement>("[data-say-page]");
      const game = holds()?.game ?? (own && { id: Number(own.dataset.sayPage), name: own.dataset.name! });
      if (!game) return;
      event.preventDefault();
      sayOf(game, verdict);
    };
    document.addEventListener("pointerover", point);
    document.addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("focusin", focus);
    addEventListener("keydown", press);
    return () => {
      clearTimeout(wait);
      document.removeEventListener("pointerover", point);
      document.removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("focusin", focus);
      removeEventListener("keydown", press);
    };
  }, []);

  if (!held?.brick.isConnected) return null;
  return createPortal(<Strip key={held.game.id} game={held.game} by={held.by} />, held.brick);
}

function Strip({ game, by }: { game: Sayable; by: Held["by"] }) {
  return (
    <div className="say-place">
      <fieldset className="say-strip" aria-label={`What do you think of ${game.name}?`} data-by={by}>
        <SayButtons game={game} keys skipped />
      </fieldset>
    </div>
  );
}

/** So far the sheet is pulled down until it goes, or so fast in pixels per millisecond. */
const [PULLED_AWAY, FLICKED] = [90, 0.45];

/** The same four things to say on a phone: large, and down where the thumb is. */
function Sheet() {
  const { pathname } = useLocation();
  const asked = useAskedAbout();
  const now = asked?.on === pathname ? asked.game : null;
  const dialog = useRef<HTMLDialogElement>(null);
  /** What it was about, so that it doesn't go empty while it slides away. */
  const [game, setGame] = useState<Sayable | null>(null);
  if (now && now !== game) setGame(now);
  useEffect(() => {
    const sheet = dialog.current!;
    if (!now) return sheet.close();
    sheet.showModal();
    // Without this the first button gets the focus, and its frame looks as if it was chosen already.
    sheet.focus({ preventScroll: true });
  }, [now]);
  useEffect(() => {
    const sheet = dialog.current!;
    // What lies around the panel belongs to the dialog itself.
    const beside = (event: MouseEvent) => event.target === sheet && askAbout(null);
    sheet.addEventListener("click", beside);
    return () => sheet.removeEventListener("click", beside);
  }, []);

  const pull = useRef<{ id: number; from: number; at: number; by: number } | null>(null);
  const down = (event: ReactPointerEvent<HTMLDialogElement>) => {
    if (event.button !== 0 || pull.current) return;
    pull.current = { id: event.pointerId, from: event.clientY, at: event.timeStamp, by: 0 };
  };
  const move = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const held = pull.current;
    if (held?.id !== event.pointerId) return;
    const way = event.clientY - held.from;
    // A finger is never quite still, and the buttons should get their tap.
    if (held.by === 0 && way < 10) return;
    if (held.by === 0) event.currentTarget.setPointerCapture(event.pointerId);
    held.by = Math.max(1, way);
    event.currentTarget.dataset.pulled = "";
    event.currentTarget.style.setProperty("--pulled", `${held.by}px`);
  };
  const up = (event: ReactPointerEvent<HTMLDialogElement>) => {
    const held = pull.current;
    if (held?.id !== event.pointerId) return;
    pull.current = null;
    delete event.currentTarget.dataset.pulled;
    event.currentTarget.style.removeProperty("--pulled");
    if (held.by > PULLED_AWAY || (held.by > 0 && held.by / (event.timeStamp - held.at) > FLICKED)) askAbout(null);
  };

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      className="say-sheet"
      aria-label={game ? `What do you think of ${game.name}?` : "What do you think?"}
      onClose={() => askAbout(null)}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
    >
      {game && (
        <div className="say-panel">
          <div className="say-game">
            {game.coverImageId && <SmallCover imageId={game.coverImageId} width={48} height={64} />}
            <p>
              What do you think of <Name>{game.name}</Name>?
            </p>
          </div>
          <div className="say-four">
            <SayButtons game={game} onSaid={() => askAbout(null)} />
          </div>
          <button type="button" className="say-close" onClick={() => askAbout(null)}>
            Never mind
          </button>
        </div>
      )}
    </dialog>
  );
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
        {shown && (
          <span key={shown.number} className="note-says" data-verdict={shown.verdict ?? undefined}>
            {shown.verdict && <Icon name={SAYS[shown.verdict].icon} />}
            <span>
              <b>{shown.says}</b>
              {shown.about && (
                <>
                  {": "}
                  <Name>{shown.about}</Name>
                </>
              )}
              {lost && <small>Gone when you close this page</small>}
            </span>
          </span>
        )}
      </output>
      {shown && !shown.undone && (canUndo || !step) && (
        <button type="button" onClick={undo}>
          <Icon name="undo" />
          Undo
        </button>
      )}
      {shown?.signIn && (
        <Link to="/sign-in" onClick={clearStep}>
          Sign in
        </Link>
      )}
    </div>
  );
}
