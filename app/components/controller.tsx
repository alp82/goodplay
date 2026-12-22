import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import type { Direction } from "../wall/move.ts";
import { move } from "../wall/navigate.ts";

/** The buttons of the standard layout that every browser maps controllers to. */
const BUTTON = { open: 0, back: 1, pick: 3, up: 12, down: 13, left: 14, right: 15 } as const;
const STICK = 0.55;
/** Holding a direction repeats it, after a moment that lets a single press be single. */
const [FIRST_REPEAT, NEXT_REPEAT] = [380, 150];

/**
 * Walks over the wall with a game controller. It does nothing until one is
 * connected, and says so when that happens.
 */
export function Controller() {
  const [connected, setConnected] = useState(false);
  const navigate = useNavigate();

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
      else if (document.querySelector("dialog[open]")) document.querySelector<HTMLDialogElement>("dialog[open]")!.close();
      else navigate(-1);
    };
    frame = requestAnimationFrame(read);
    const other = () => delete document.documentElement.dataset.input;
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
        <span>
          Controller connected. Move over the wall with the directions, <b>A</b> opens, <b>B</b> goes back, <b>Y</b> picks one for you.
        </span>
      )}
    </output>
  );
}

function pressed(pad: Gamepad): Direction | "open" | "back" | "pick" | null {
  for (const [name, index] of Object.entries(BUTTON)) if (pad.buttons[index]?.pressed) return name as keyof typeof BUTTON;
  const [x = 0, y = 0] = pad.axes;
  if (Math.max(Math.abs(x), Math.abs(y)) < STICK) return null;
  if (Math.abs(x) > Math.abs(y)) return x < 0 ? "left" : "right";
  return y < 0 ? "up" : "down";
}

function isDirection(what: string): what is Direction {
  return what === "left" || what === "right" || what === "up" || what === "down";
}

function go(direction: Direction) {
  const wall = document.activeElement?.closest<HTMLElement>(".wall ul");
  if (wall) {
    if (!move(wall, direction)) scrollBy({ top: { up: -300, down: 300, left: 0, right: 0 }[direction] });
    return;
  }
  // The first press only shows where you are: on the first cover in sight.
  const inSight = [...document.querySelectorAll<HTMLElement>(".tile")].find((tile) => {
    const { top, bottom } = tile.getBoundingClientRect();
    return top >= 0 && top < innerHeight && bottom > 0;
  });
  if (inSight) inSight.focus();
  else scrollBy({ top: { up: -300, down: 300, left: 0, right: 0 }[direction] });
}
