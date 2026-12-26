/** What a test can ask about the page that it looks at. */
export interface Eyes {
  /** Nothing is on its way and nothing moves any more. Each wait has a number of its own. */
  isStill(wait: number): boolean;
  /** What sticks out of the window on the left or right. */
  sideways(): string[];
  /** Remembers how everything looks that can have the focus. Gives how many there are. */
  beforeFocus(): number;
  /** Where the keyboard is now: null for the page itself. `isAgain` when it was there before. */
  focused(): { name: string; isAgain: boolean; faults: string[] } | null;
  /** What the keyboard should have reached, and what can be pressed only with a mouse. */
  missed(passedBy: string): string[];
  /** What a thumb can't hit well: it has fewer than `own` pixels itself in a direction, or fewer than `least` before the thumb presses something else. The second doesn't count for what is `tight`. */
  small(sizes: { least: number; own: number }, not: { passedBy: string; tight: string }): string[];
  /** What was moved across the page so far. */
  moved(): string[];
}

declare global {
  interface Window {
    eyes: Eyes;
    __reactRouterDataRouter?: { state: { initialized: boolean; navigation: { state: string } } };
  }
}

/**
 * Runs in the browser before anything of the page does. It is sent there as
 * text, so it can use nothing from outside of itself.
 */
export function openEyes(): void {
  const MOVES = ["transform", "translate", "scale", "rotate"];
  const CAN_FOCUS = "a[href], button, input, select, textarea, summary, [tabindex]";
  let isAwake = false;
  let asked = 0;
  let stillFor = 0;
  let waits = 0;
  /** The page has asked the browser for a step back or forward, and that hasn't come yet. An address that is opened in this moment is called off. */
  let isStepping = false;
  /** The address at the last look, how far down the page was, and how large the window. After the first and the last have changed, what the page makes of it follows some pictures later. While it glides the second changes. */
  let stoodAt = "";
  const moved = new Set<string>();

  // Every page listens for keys as soon as its scripts have taken it over, and does all else that it does then in the same moment.
  const listen = window.addEventListener.bind(window);
  window.addEventListener = (type: string, ...rest: [EventListenerOrEventListenerObject, (boolean | AddEventListenerOptions)?]) => {
    if (type === "keydown") isAwake = true;
    listen(type, ...rest);
  };
  const { go } = History.prototype;
  History.prototype.go = function (by) {
    isStepping = true;
    go.call(this, by);
  };
  // It hears of a step before the page does, which may ask for the next one right then.
  for (const type of ["popstate", "pagehide"]) listen(type, () => (isStepping = false));
  const { fetch } = window;
  window.fetch = async (...question) => {
    asked += 1;
    try {
      return await fetch(...question);
    } finally {
      asked -= 1;
    }
  };

  const nameOf = (element: Element): string => {
    const words = (element.getAttribute("aria-label") ?? (element as HTMLElement).innerText ?? element.textContent ?? "").replace(/\s+/g, " ").trim();
    const label = words || (element as HTMLInputElement).labels?.[0]?.textContent?.trim() || element.getAttribute("title") || "";
    const kind = element.tagName.toLowerCase() + (typeof element.className === "string" && element.className ? `.${element.className.trim().split(/\s+/)[0]}` : "");
    return label ? `"${label.length > 40 ? `${label.slice(0, 40)}…` : label}" (${kind})` : kind;
  };
  const isSeen = (element: Element) => {
    const { width, height } = element.getBoundingClientRect();
    return width > 0 && height > 0 && element.checkVisibility({ opacityProperty: true, visibilityProperty: true }) && !element.closest("[inert]");
  };
  const isHiddenForEyes = (element: Element) => element.closest(".visually-hidden, .skip:not(:focus)") !== null;
  const isEndless = (animation: Animation) => animation.effect?.getComputedTiming().endTime === Infinity;
  /** A light that wanders, or a hint that goes away by itself. Nobody waits for the end of it. */
  const isSlow = (animation: Animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0) > 3000;
  /** What is tied to scrolling, such as the ring at the end of a page. It stands still while nobody scrolls, and says all the same that it runs. */
  const followsTheHand = (animation: Animation) => animation.timeline !== document.timeline;

  const noteMove = (animation: Animation, element: Element) => {
    const frames = animation.effect instanceof KeyframeEffect ? animation.effect.getKeyframes() : [];
    if (MOVES.some((property) => new Set(frames.map((frame) => frame[property] ?? "none")).size > 1)) moved.add(nameOf(element));
  };
  const animate = Element.prototype.animate;
  Element.prototype.animate = function (...how) {
    const animation = animate.apply(this, how);
    noteMove(animation, this);
    return animation;
  };
  for (const type of ["animationstart", "transitionrun"]) {
    listen(type, (event) => {
      const element = event.target as Element;
      for (const animation of element.getAnimations({ subtree: true })) if (animation instanceof CSSTransition || animation instanceof CSSAnimation) noteMove(animation, element);
    }, true);
  }

  /** One page goes over into the next. The browser may still show the one before. */
  const isChanging = () => Boolean((document as { activeViewTransition?: unknown }).activeViewTransition);

  /** Every frame and ground that somebody sees on it, on what it stands in and on what it holds. A search line shows it on all of its form. */
  const framesOf = (element: Element): Set<string> => {
    const around = [element, element.parentElement, element.parentElement?.parentElement, element.closest("form"), ...[...element.querySelectorAll("*")].slice(0, 20)].filter((one) => one instanceof Element);
    const frames = new Set<string>();
    for (const [index, one] of around.entries()) {
      for (const part of ["", "::before", "::after"]) {
        const look = getComputedStyle(one, part || null);
        if (part && look.content === "none") continue;
        if (Number(look.opacity) < 0.5) continue;
        const add = (what: string) => frames.add(`${index}${part} ${what}`);
        if (look.outlineStyle !== "none" && parseFloat(look.outlineWidth) >= 2 && stands(look.outlineColor)) add(`outline ${look.outlineColor}`);
        if (look.boxShadow !== "none") add(`shadow ${look.boxShadow}`);
        if (parseFloat(look.borderTopWidth) > 0) add(`border ${look.borderTopWidth} ${look.borderTopColor}`);
        add(`ground ${look.backgroundColor}`);
      }
    }
    return frames;
  };
  /** Whether a frame of this color can be seen in the dark room: 3 to 1, as the rules for everybody ask. */
  const stands = (color: string) => {
    const [red = 0, green = 0, blue = 0, alpha = 1] = (color.match(/[\d.]+/g) ?? []).map(Number);
    const light = ([part, share]: [number, number]) => {
      const value = part / 255;
      return share * (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
    };
    const bright = light([red, 0.2126]) + light([green, 0.7152]) + light([blue, 0.0722]);
    return alpha > 0.5 && (bright + 0.05) / (0.0094 + 0.05) >= 3;
  };
  /** Far from the window, where the browser draws nothing yet. There Firefox stops what moves until somebody comes near. */
  const isSkipped = ({ effect }: Animation) => effect instanceof KeyframeEffect && effect.target?.checkVisibility({ contentVisibilityAuto: true }) === false;
  const looked = new Map<Element, Set<string>>();
  const reached = new Set<Element>();
  /** Whoever stands in for it: a covered checkbox has a label that shows it. */
  const isPressed = (element: Element, x: number, y: number) => {
    const there = document.elementFromPoint(x, y);
    return there !== null && [element, ...((element as HTMLInputElement).labels ?? [])].some((one) => one.contains(there));
  };
  const isHit = (element: Element, x: number, y: number) => isPressed(element, x, y) || document.elementFromPoint(x, y)?.contains(element) === true;
  /** Whether a tap there presses something else. */
  const isOther = (element: HTMLElement, x: number, y: number) => {
    const there = document.elementFromPoint(x, y)?.closest("a[href], button, input, select, summary, label");
    return Boolean(there) && !isHit(element, x, y);
  };
  const focusable = () => [...document.querySelectorAll<HTMLElement>(CAN_FOCUS)].filter((element) => element.tabIndex >= 0 && !(element as HTMLButtonElement).disabled && isSeen(element));

  window.eyes = {
    isStill(wait) {
      // What was just pressed shows in the next picture, so none from before that counts as the last one.
      if (wait !== waits) [waits, stillFor] = [wait, Math.min(stillFor, 4)];
      // oxlint-disable-next-line no-underscore-dangle -- the router calls it so
      const state = window.__reactRouterDataRouter?.state;
      const isReady = isAwake && asked === 0 && !isStepping && state?.initialized === true && state.navigation.state === "idle" && !isChanging() && document.fonts.status === "loaded" && document.readyState === "complete" &&
        document.getAnimations().every((animation) => animation.playState !== "running" || isSkipped(animation) || isSlow(animation) || followsTheHand(animation)) &&
        [...document.images].every((image) => image.complete || image.loading === "lazy");
      const standsAt = `${location.href} ${scrollY} ${innerWidth} ${innerHeight}`;
      stillFor = isReady && standsAt === stoodAt ? stillFor + 1 : 0;
      stoodAt = standsAt;
      // What has just arrived is shown a moment later, and may ask for more. On a busy computer that takes some pictures more.
      return stillFor >= 6;
    },

    sideways() {
      const wide = document.documentElement.clientWidth;
      const out: string[] = [];
      for (const element of document.body.querySelectorAll("*")) {
        const holds = element.matches("a, button, input, select, img, table") || [...element.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent!.trim() !== "");
        if (!holds) continue;
        const { left, right } = element.getBoundingClientRect();
        const by = Math.max(right - wide, -left);
        if (by <= 1 || !isSeen(element) || isHiddenForEyes(element) || element.closest("[aria-hidden=true]")) continue;
        let around = element.parentElement;
        // A page cuts off what goes from edge to edge of the window. That excuses nothing else in it.
        while (around && around !== document.body && (around.matches("main") || getComputedStyle(around).overflowX === "visible")) around = around.parentElement;
        // What stands in a row that can be pushed is reached that way.
        if (around && around !== document.body) continue;
        out.push(`${nameOf(element)} sticks out ${Math.round(by)} pixels on the ${right - wide > -left ? "right" : "left"}`);
      }
      const pushed = document.documentElement.scrollWidth - wide;
      if (pushed > 0 && out.length === 0) out.push(`the page can be pushed ${pushed} pixels sideways`);
      return out;
    },

    beforeFocus() {
      // Something may have the focus already. It would look the same later, and Tab would go on from there.
      document.body.tabIndex = -1;
      document.body.focus({ preventScroll: true });
      document.body.removeAttribute("tabindex");
      const all = focusable();
      looked.clear();
      reached.clear();
      for (const element of all) looked.set(element, framesOf(element));
      return all.length;
    },

    focused() {
      const element = document.activeElement;
      if (!element || element === document.body || element === document.documentElement) return null;
      for (const animation of document.getAnimations()) if (!isEndless(animation)) animation.finish();
      const name = nameOf(element);
      const faults: string[] = [];
      const before = looked.get(element);
      if (![...framesOf(element)].some((frame) => !before?.has(frame))) faults.push(`${name} doesn't show that it has the focus`);
      const { left, right, top, bottom, width, height } = element.getBoundingClientRect();
      const places = [[0.5, 0.5], [0.1, 0.5], [0.9, 0.5], [0.5, 0.15], [0.5, 0.85]] as const;
      if (bottom <= 0 || top >= innerHeight || right <= 0 || left >= innerWidth) faults.push(`${name} has the focus outside of the window`);
      else if (!places.some(([x, y]) => isHit(element, left + width * x, top + height * y))) faults.push(`${name} has the focus below something else`);
      const isAgain = reached.has(element);
      reached.add(element);
      return { name, isAgain, faults };
    },

    missed(passedBy) {
      const never = focusable().filter((element) => !reached.has(element) && element.tabIndex >= 0).map((element) => `Tab never comes to ${nameOf(element)}`);
      const presses = [...document.body.querySelectorAll("*")].filter((element) => {
        const isForMouse = getComputedStyle(element).cursor === "pointer" && (!element.parentElement || getComputedStyle(element.parentElement).cursor !== "pointer");
        return isForMouse && isSeen(element) && !element.closest(passedBy) && !element.closest("label") && !element.closest(CAN_FOCUS) && !element.querySelector(CAN_FOCUS);
      });
      const passed = [...document.querySelectorAll<HTMLElement>(CAN_FOCUS)].filter((element) => element.tabIndex < 0 && element.matches("a, button, input, select, textarea") && isSeen(element) && !element.closest(passedBy));
      return [...never, ...presses.map((element) => `${nameOf(element)} can be pressed with a mouse and not with the keyboard`), ...passed.map((element) => `Tab passes ${nameOf(element)} by`)];
    },

    small({ least, own }, { passedBy, tight }) {
      const half = least / 2;
      const found: string[] = [];
      for (const element of document.querySelectorAll<HTMLElement>("a[href], button, input, select, summary")) {
        if ((element as HTMLButtonElement).disabled || !isSeen(element) || isHiddenForEyes(element) || element.closest(passedBy)) continue;
        // A link inside of a sentence is as high as its line.
        const isInText = getComputedStyle(element).display === "inline" && [...element.parentElement!.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && /\p{L}/u.test(node.textContent!));
        if (isInText) continue;
        element.scrollIntoView({ block: "center", inline: "center", behavior: "instant" });
        const { left, top, width, height } = element.getBoundingClientRect();
        const [x, y] = [left + width / 2, top + height / 2];
        // A phone gives a tap to the nearest thing that can be pressed, so what counts is how far it is to another one.
        const reach = (across: number, down: number, isThere: (x: number, y: number) => boolean) => {
          let far = 0;
          while (far < half && isThere(x + across * (far + 1), y + down * (far + 1))) far += 1;
          return far;
        };
        const sizeOf = (isThere: (x: number, y: number) => boolean) => [Math.max(width, reach(-1, 0, isThere) + reach(1, 0, isThere)), Math.max(height, reach(0, -1, isThere) + reach(0, 1, isThere))] as const;
        const itself = sizeOf((across, down) => isPressed(element, across, down));
        const around = sizeOf((across, down) => !isOther(element, across, down));
        const few = Math.min(...itself) < own - 1 ? itself : Math.min(...around) < least - 1 && !element.closest(tight) ? around : null;
        if (few) found.push(`${nameOf(element)} has only ${Math.round(few[0])} by ${Math.round(few[1])} pixels for a thumb`);
      }
      scrollTo({ top: 0, behavior: "instant" });
      return [...new Set(found)];
    },

    moved: () => [...moved],
  };
}
