import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import type { Direction } from "../wall/move.ts";
import { move, moveOnPage, STOPS } from "../wall/navigate.ts";

/** The buttons of the standard layout that every browser maps controllers to. */
const BUTTON = {
  open: 0, back: 1, away: 2, pick: 3, earlier: 4, later: 5, less: 6, more: 7, up: 12, down: 13, left: 14, right: 15,
} as const;
type Press = keyof typeof BUTTON;
const STICK = 0.55;
const LEGEND = {
  wall: [["A", "Open"], ["B", "Back"], ["Y", "Pick one for me"]],
  feel: [["A", "Open"], ["B", "Back"], ["LB RB", "Ideas"], ["LT RT", "Less, more"], ["X", "Remove"]],
} as const;
/** Holding a direction repeats it, after a moment that lets a single press be single. */
const [FIRST_REPEAT, NEXT_REPEAT] = [380, 150];

/**
 * Walks over the wall with a game controller, and over the words and ideas of
 * a search by feel. It does nothing until one is connected, and then shows for
 * a moment which button does what.
 */
export function Controller() {
  const [connected, setConnected] = useState(false);
  const navigate = useNavigate();
  const byFeel = useLocation().pathname === "/feel";

  useEffect(() => {
    const count = () => setConnected(navigator.getGamepads?.().some((pad) => pad?.mapping === "standard") ?? false);
    count();
    addEventListener("gamepadconnected", count);
    addEventListener("gamepaddisconnected", count);
    return () => {
      removeEventListener("gamepadconnected", count);
      removeEventListener("gamepaddisconnected", count);
    };
  }, []);

  useEffect(() => {
    if (!connected) return;
    let frame = 0;
    let held: { what: string; next: number } | null = null;
    const read = (now: number) => {
      frame = requestAnimationFrame(read);
      const pad = navigator.getGamepads().find((entry) => entry?.mapping === "standard");
      const what = pad && document.hasFocus() ? pressed(pad) : null;
      if (!what) {
        held = null;
        return;
      }
      const again = held?.what === what;
      if (again && (now < held!.next || !isDirection(what))) return;
      held = { what, next: now + (again ? NEXT_REPEAT : FIRST_REPEAT) };
      document.documentElement.dataset.input = "controller";
      if (isDirection(what)) go(what);
      else if (what === "open") (document.activeElement as HTMLElement | null)?.click();
      else if (what === "pick") (document.querySelector<HTMLElement>("dialog[open] .quiet") ?? document.querySelector<HTMLElement>(".pick-button"))?.click();
      else if (what === "earlier" || what === "later") goToIdea(what === "later" ? 1 : -1);
      else if (what === "less" || what === "more" || what === "away") turnWord(what);
      else if (document.querySelector("dialog[open]")) document.querySelector<HTMLDialogElement>("dialog[open]")!.close();
      else if (document.querySelector("[data-closes]")) press("Escape");
      else navigate(-1);
    };
    frame = requestAnimationFrame(read);
    const other = (event: Event) => event.isTrusted && delete document.documentElement.dataset.input;
    addEventListener("pointermove", other);
    addEventListener("keydown", other);
    return () => {
      cancelAnimationFrame(frame);
      removeEventListener("pointermove", other);
      removeEventListener("keydown", other);
    };
  }, [connected, navigate]);

  return (
    <output className="controller-note">
      {connected && (
        <span key={String(byFeel)}>
          {(byFeel ? LEGEND.feel : LEGEND.wall).map(([button, does]) => (
            <span key={button}>
              <b>{button}</b> {does}
            </span>
          ))}
        </span>
      )}
    </output>
  );
}

function pressed(pad: Gamepad): Press | null {
  for (const [name, index] of Object.entries(BUTTON)) if (pad.buttons[index]?.pressed) return name as Press;
  const [x = 0, y = 0] = pad.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

function isDirection(what: string): what is Direction {
  return what === "left" || what === "right" || what === "up" || what === "down";
}

function go(direction: Direction) {
  const at = document.activeElement;
  const wall = at?.closest<HTMLElement>(".wall ul");
  if ((wall && move(wall, direction)) || moveOnPage(direction)) return;
  // The first press only shows where you are: on the first cover in sight, or on a page without covers on the first thing to press.
  const inSight = at?.matches(STOPS) ? null : (firstInSight(".tile") ?? firstInSight(`main :is(${STOPS})`));
  if (inSight) inSight.focus();
  else scrollBy({ top: { up: -300, down: 300, left: 0, right: 0 }[direction] });
}

function firstInSight(what: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(what)].find((one) => {
    const { top, bottom, width } = one.getBoundingClientRect();
    return width > 0 && top >= 0 && top < innerHeight && bottom > 0;
  });
}

/** Presses a key where the focus is, for what the keyboard can do already. */
function press(key: string) {
  document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true }));
}

/** Goes to the next idea. From elsewhere it begins at the near end. */
function goToIdea(step: 1 | -1) {
  const ideas = [...document.querySelectorAll<HTMLElement>(".ideas button")];
  const at = ideas.indexOf(document.activeElement as HTMLElement);
  const next = at < 0 ? (step > 0 ? 0 : ideas.length - 1) : at + step;
  ideas[next]?.focus();
}

/** Turns the word that has the focus. From elsewhere the first press goes to the last word, so that nobody turns one unseen. */
function turnWord(how: "less" | "more" | "away") {
  if (document.activeElement?.matches("[data-word] > button")) press({ less: "-", more: "+", away: "Delete" }[how]);
  else [...document.querySelectorAll<HTMLElement>("[data-word] > button")].at(-1)?.focus();
}
