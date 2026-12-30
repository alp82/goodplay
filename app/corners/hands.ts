import type { OwnWord } from "../../core/taste/verdicts.ts";
import { ownList, sayWord } from "../taste/store.ts";
import { closeIn, heldNow, hold, IS_DONE, isCoarse, letGo, overNow, pointAt, STAYS } from "./held.ts";
import { BY_KEY } from "./order.ts";
import { press, stageNow } from "./stage.ts";
import { isTyping } from "./typing.ts";

/*
 * Everything that hands do to the signs on the covers. No sign takes an event
 * for itself: the page and both planets hear all of them, as if nothing lay
 * there. Only a press that begins and ends on a sign is kept from them. So one
 * drags, turns, zooms and scrolls right through the signs.
 */

/** A press that moves further is none, and so wide is a finger, in pixels. */
const [MOVES, FINGER] = [6, 44];
/** Somebody who only crosses a cover with the mouse wants to see it, not its signs. */
const [RESTS, LEAVES] = [60, 90];
/** So far a page is pushed before what a finger has opened closes. */
const PUSHED = 40;
/** Where the page stood when a hand came down. */
let from = 0;

interface Press {
  id: number;
  x: number;
  y: number;
  on: HTMLElement | null;
  /** What hears the hand, when a planet lies there. */
  planet: Element | null;
}
let pressed: Press | null = null;
/** The browser still makes a click out of a press that has said something. */
let eatsClick = false;
let isByKeys = false;
export const leadsByKeys = () => isByKeys;

const SIGNS = ".own-sign:not([data-shut])";
const boxOf = (target: EventTarget | null) => (target instanceof Element ? target.closest("[data-game]:not([inert])") : null)?.querySelector<HTMLElement>(":scope > .corners") ?? null;
const planetAt = (target: EventTarget | null) => (target instanceof Element && target.closest(".planet") ? target : null);
const wordOn = (sign: HTMLElement | null) => (sign?.dataset.say as OwnWord | undefined) ?? null;

/** The nearest of these, as far as a hand there means any of them. */
function nearest(signs: Iterable<HTMLElement>, x: number, y: number, reach: (box: DOMRect) => readonly [number, number]): HTMLElement | null {
  let [best, least]: [HTMLElement | null, number] = [null, Infinity];
  for (const sign of signs) {
    const box = sign.getBoundingClientRect();
    const [dx, dy] = [Math.abs(x - box.left - box.width / 2), Math.abs(y - box.top - box.height / 2)];
    const [wide, tall] = reach(box);
    if (box.width === 0 || dx > wide || dy > tall || Math.hypot(dx, dy) >= least) continue;
    [best, least] = [sign, Math.hypot(dx, dy)];
  }
  return best;
}
const itself = ({ width, height }: DOMRect) => [width / 2, height / 2] as const;
const asFinger = ({ width, height }: DOMRect) => [Math.max(FINGER, width) / 2, Math.max(FINGER, height) / 2] as const;
const anywhere = () => [Infinity, Infinity] as const;
const isIn = ({ left, right, top, bottom }: DOMRect, x: number, y: number, more = 0) => x >= left - more && x <= right + more && y >= top - more && y <= bottom + more;

/** The sign that a mouse there means. An open row means its nearest one everywhere, also between two of them, and where it reaches over the other corner. The word above it is no sign: a press there means the game. */
function signUnder(x: number, y: number): HTMLElement | null {
  const box = heldNow()?.box;
  if (!box) return null;
  const row = box.querySelector(`.corners-open[data-open] [data-say="${overNow()}"]`)?.closest(".corners-row");
  if (row && isIn(row.getBoundingClientRect(), x, y)) return nearest(row.querySelectorAll<HTMLElement>(SIGNS), x, y, anywhere);
  return nearest(box.querySelectorAll<HTMLElement>(SIGNS), x, y, itself);
}
/** The one that a finger means. Where a cover is closed, that is whatever stands in its corners. */
function signTouched(x: number, y: number, target: EventTarget | null): HTMLElement | null {
  const open = heldNow()?.box;
  const on = open ? nearest(open.querySelectorAll<HTMLElement>(SIGNS), x, y, asFinger) : null;
  if (on) return on;
  const own = boxOf(target);
  const boxes = own ? [own] : planetAt(target) ? document.querySelectorAll<HTMLElement>(".page:not([data-lies]) .corners-room .corners") : [];
  const closed = [...boxes].filter((box) => box !== open).flatMap((box) => [...box.querySelectorAll<HTMLElement>(".said-sign, .corners-more[data-quiet]")]);
  return nearest(closed, x, y, asFinger);
}

/** A sign may still come up or grow below a press that began beside it. It lets that through to the cover, or the click would belong to neither. It ends with the next move or key and not with the press, because the click comes after that. */
const goesThrough = (does: boolean) => document.documentElement.toggleAttribute("data-press-through", does);

function down(event: PointerEvent): void {
  if (!event.isTrusted) return;
  [isByKeys, eatsClick, from] = [false, false, scrollY];
  if (event.button !== 0 || !event.isPrimary) return;
  const { clientX: x, clientY: y, pointerId: id, target } = event;
  const isFinger = event.pointerType !== "mouse";
  const on = isFinger ? signTouched(x, y, target) : signUnder(x, y);
  goesThrough(!isFinger && !on);
  pressed = { id, x, y, on, planet: planetAt(target) };
  on?.setAttribute("data-down", "");
  press(on !== null);
  if (!on && isFinger) letGo();
}

function move(event: PointerEvent): void {
  if (!event.isTrusted) return;
  const { clientX: x, clientY: y, target } = event;
  const isMouse = event.pointerType === "mouse";
  if (pressed && Math.hypot(x - pressed.x, y - pressed.y) > MOVES) {
    // Whoever turns the planet or pushes the page goes on with that.
    if (!isMouse || pressed.planet) letGo();
    forget();
  }
  if (!isMouse) return;
  if (event.movementX !== 0 || event.movementY !== 0) isByKeys = false;
  if (event.buttons !== 0) return;
  goesThrough(false);
  const on = signUnder(x, y);
  pointAt(wordOn(on));
  // On a planet the next cover would come closer under a sign that reaches over the edge. Signs that the keys have opened don't hold a mouse up: it takes over, wherever it comes down.
  if (heldNow()?.by !== "keys" && (on || isAmongSigns(x, y)) && planetAt(target)) event.stopImmediatePropagation();
}
function isAmongSigns(x: number, y: number): boolean {
  const held = heldNow();
  if (held?.by !== "mouse" || !held.box.closest(".corners-room")) return false;
  return [...held.box.querySelectorAll(`${SIGNS}, .corners-word`)].some((part) => isIn(part.getBoundingClientRect(), x, y, MOVES));
}
function forget(): void {
  pressed?.on?.removeAttribute("data-down");
  pressed = null;
  press(false);
}

const opens = (sign: HTMLElement) => {
  const box = sign.closest<HTMLElement>(".corners");
  if (box) hold(box, "finger");
};
function up(event: PointerEvent): void {
  if (!event.isTrusted || pressed?.id !== event.pointerId) return;
  const { on, planet } = pressed;
  forget();
  if (event.type !== "pointerup" || !on) return;
  eatsClick = true;
  if (planet) {
    event.stopImmediatePropagation();
    endsOn(planet, event);
  }
  const word = wordOn(on);
  const isSign = on.matches(".own-sign");
  if (isSign) on.click();
  else opens(on);
  // Whoever has said it with a finger is done soon.
  closeIn(isSign && word ? IS_DONE : STAYS);
}
/** The planet lets go of what it holds as if nothing was pressed, and a mouse is still on the same cover for it. */
function endsOn(planet: Element, { pointerId, pointerType, clientX, clientY }: PointerEvent): void {
  const says = (type: string, x: number, y: number) => planet.dispatchEvent(new PointerEvent(type, { pointerId, pointerType, clientX: x, clientY: y, bubbles: true }));
  says("pointercancel", clientX, clientY);
  const box = heldNow()?.box.getBoundingClientRect();
  if (box && pointerType === "mouse") says("pointermove", box.left + box.width / 2, box.top + box.height / 2);
}

function click(event: MouseEvent): void {
  // A program or a screen reader presses the sign itself.
  if (!event.isTrusted || event.detail === 0 || !eatsClick) return;
  eatsClick = false;
  event.preventDefault();
  event.stopImmediatePropagation();
}

// --- Which cover of a wall is meant. A planet says it itself, see `stage.ts`.
let wait: ReturnType<typeof setTimeout> | undefined;
/** Where the mouse was last. Something may change below one that lies still, and then the keyboard keeps its cover. */
let at = "";
function point(event: PointerEvent): void {
  if (event.pointerType !== "mouse" || isCoarse() || event.buttons !== 0 || planetAt(event.target)) return;
  const { clientX: x, clientY: y } = event;
  const held = heldNow();
  const isStill = !at || at === `${x} ${y}`;
  // The keyboard has two rows. Switching to one under the plus would move it away from the click.
  if (held?.by === "keys" && (isStill || signUnder(x, y)?.matches(".list-add"))) return;
  if (held?.by === "mouse" && signUnder(x, y)) return;
  const box = boxOf(event.target);
  clearTimeout(wait);
  if (held && box === held.box && held.by === "mouse") return;
  if (box && held) hold(box, "mouse");
  else wait = setTimeout(() => (box ? hold(box, "mouse") : letGo()), box ? RESTS : LEAVES);
}
function focus({ target }: FocusEvent): void {
  const tile = target instanceof Element && target.matches("[data-game] > :is(a, button):focus-visible:not(.unveil)") ? target : null;
  const box = boxOf(tile);
  const held = heldNow();
  if (box) {
    // Whatever the mouse was about to do came before this.
    clearTimeout(wait);
    hold(box, "keys");
  } else if (held?.by === "keys" && !stageNow() && !held.box.contains(target as Node)) letGo();
}

function key(event: KeyboardEvent): void {
  isByKeys = true;
  if (event.key === "Escape" && heldNow()?.by === "finger") return letGo();
  const word = BY_KEY[Number(event.key) - 1];
  if (!word || event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || isTyping(event.target) || document.querySelector("dialog[open]")) return;
  const page = document.querySelector<HTMLElement>(".page:not([data-lies]) [data-say-page]");
  const game = heldNow()?.game ?? (page && { id: Number(page.dataset.sayPage), name: page.dataset.name ?? "" });
  if (!game || (word === "played" && ownList.state.states.get(game.id) !== word)) return;
  event.preventDefault();
  sayWord(game, word);
}

/** Hears everything before a page or a planet does. Gives what ends it. */
export function hearHands(): () => void {
  const used = new AbortController();
  const { signal } = used;
  const first = { capture: true, signal } as const;
  addEventListener("pointerdown", down, first);
  addEventListener("pointermove", move, first);
  for (const end of ["pointerup", "pointercancel"] as const) addEventListener(end, up, first);
  addEventListener("click", click, first);
  // A sign that was pressed doesn't take the focus, or nobody would know whether somebody stands in it.
  addEventListener("mousedown", (event) => (eatsClick || pressed?.on) && event.preventDefault(), first);
  addEventListener("keydown", key, { signal });
  addEventListener("keydown", () => {
    isByKeys = true;
    goesThrough(false);
  }, first);
  addEventListener("pointerover", point, { signal });
  addEventListener("pointermove", (event) => {
    // A slow page can come up under a mouse that lies on a cover already. Nothing tells of that again, so the first move does.
    if (!at) point(event);
    at = `${event.clientX} ${event.clientY}`;
  }, { signal });
  document.documentElement.addEventListener("pointerleave", () => {
    clearTimeout(wait);
    if (heldNow()?.by === "mouse" && !stageNow()) letGo();
  }, { signal });
  addEventListener("focusin", focus, { signal });
  addEventListener("wheel", () => heldNow()?.box.closest(".corners-room") && letGo(), { ...first, passive: true });
  addEventListener("scroll", () => {
    if (heldNow()?.by === "finger" && Math.abs(scrollY - from) > PUSHED) letGo();
  }, { passive: true, signal });
  return () => {
    clearTimeout(wait);
    used.abort();
  };
}
