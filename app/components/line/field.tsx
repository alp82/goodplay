import { type KeyboardEvent, useCallback, useEffect, useRef, useState } from "react";
import type { Completer, Completions } from "../../../core/find/complete.ts";
import { useRouter } from "../../word-planet/use-router.ts";
import { askCatalog } from "./ask.ts";
import type { Wish } from "./use-wish.ts";
import * as say from "../../texts/line.ts";

/** So long the hand has to rest until the planet answers, in milliseconds. */
const RESTS = { least: 450, most: 700 };
/** It rests when nothing comes for so many times as long as it usually takes for a letter: somebody who types with two fingers looks for each of them. */
const TIMES = 2.5;
/** What most people take from one letter to the next. */
const USUAL = 240;
/** Nobody waits longer than this for the words that complete others. */
const PATIENCE = 2_000;

let coming: Promise<Completer> | null = null;
/** The words come when somebody goes to the field, and stay. */
const bringCompleter = (): Promise<Completer> => (coming ??= Promise.all([import("../../../core/find/complete.ts"), askCatalog<Completions>("/games/words")])
  .then(([{ Completer }, words]) => new Completer(words))
  .catch((error: unknown) => {
    coming = null;
    throw error;
  }));

/** Learns how quickly somebody types, and says how long to wait for the next letter. */
function usePace() {
  const pace = useRef({ takes: USUAL, at: 0 });
  const note = () => {
    const { takes, at } = pace.current;
    const gap = performance.now() - at;
    // After a longer break it is a new wish.
    pace.current = { takes: gap < RESTS.most * 2 ? takes * 0.75 + gap * 0.25 : takes, at: performance.now() };
  };
  const rests = useCallback(() => Math.min(RESTS.most, Math.max(RESTS.least, pace.current.takes * TIMES)), []);
  return { note, rests };
}

/**
 * Takes what somebody types. The rest of the word stands behind it, and the
 * planet shows both together, once the hand rests. Tab takes that rest, and
 * Enter searches for what stands there.
 */
export function Field({ text: shown, wish }: { text: string; wish: Wish }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState(shown);
  const [completer, setCompleter] = useState<Completer | null>(null);
  /** Somebody has gone to the field, and the words are on their way. */
  const [waits, setWaits] = useState(false);
  /** This was meant as it stands there. */
  const [meant, setMeant] = useState<string | null>(null);
  const asked = useRef(shown);
  const rest = meant === text ? "" : (completer?.restOf(text) ?? "");
  const { ask, settle } = wish;
  const { note, rests } = usePace();

  const write = useCallback((next: string) => {
    if (input.current) input.current.value = next;
    setText(next);
  }, []);
  const search = useCallback((whole: string, isTyped = false) => {
    asked.current = ask({ text: whole.trim() }, isTyped).text;
  }, [ask]);

  // Somebody may have typed before all this was here.
  useEffect(() => {
    if (input.current && input.current.value !== asked.current) setText(input.current.value);
  }, []);
  // Whatever else changes the text, such as going back or a word that was let go, stands here too.
  useEffect(() => {
    if (shown === asked.current) return;
    asked.current = shown;
    write(shown);
    setMeant(shown);
  }, [shown, write]);
  useEffect(() => {
    const whole = (text + rest).trim();
    if (waits || whole === asked.current || whole.length === 1) return;
    // A game can still be on its way, or this line asleep below it.
    const here = location.pathname;
    const left = () => (router.state.navigation.location ?? router.state.location).pathname !== here || input.current?.closest("[data-lies]");
    if (left()) return;
    const timer = setTimeout(() => {
      if (!left()) search(whole, true);
    }, rests());
    const stop = router.subscribe(() => {
      if (left()) clearTimeout(timer);
    });
    return () => {
      clearTimeout(timer);
      stop();
    };
  }, [text, rest, waits, search, rests, router]);

  const bring = () => {
    if (completer || waits) return;
    setWaits(true);
    const enough = setTimeout(() => setWaits(false), PATIENCE);
    void bringCompleter().then(setCompleter, () => {}).finally(() => {
      clearTimeout(enough);
      setWaits(false);
    });
  };
  /** This is what somebody wants, without waiting. */
  const mean = (whole: string) => {
    write(whole);
    setMeant(whole);
    search(whole);
    settle();
  };
  const take = () => mean(text + rest);
  const press = (event: KeyboardEvent<HTMLInputElement>) => {
    const { key, currentTarget: { value, selectionStart }, nativeEvent } = event;
    if (nativeEvent.isComposing || event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return;
    if (rest && (key === "Tab" || (key === "ArrowRight" && selectionStart === value.length))) take();
    else if (key === "Enter") {
      mean(rest && !completer?.isFinished(text) ? text + rest : text);
      // The on-screen keyboard covers half of what was found.
      if (matchMedia("(pointer: coarse)").matches) event.currentTarget.blur();
    } else if (key === "Escape" && text) mean("");
    else if (key === "Escape") event.currentTarget.blur();
    else return;
    event.preventDefault();
  };
  return (
    <span className="line-field">
      <input
        ref={input} id="search" type="search" name="q" defaultValue={shown} maxLength={100} placeholder={say.lineHint} enterKeyHint="search"
        autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} aria-autocomplete="inline" aria-describedby="line-rest"
        onPointerEnter={bring} onFocus={bring} onBlur={settle} onInput={({ currentTarget }) => {
          note();
          setText(currentTarget.value);
        }} onKeyDown={press}
      />
      {rest && (
        <span className="line-rest">
          <i aria-hidden="true">{text}</i>
          {/* A phone has no Tab. */}
          <button type="button" tabIndex={-1} aria-hidden="true" onPointerDown={(event) => event.preventDefault()} onClick={take}>{rest}</button>
        </span>
      )}
      <output id="line-rest" className="visually-hidden">{rest && say.tabTakes(text + rest)}</output>
    </span>
  );
}
