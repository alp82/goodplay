import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useLocation, useNavigate } from "react-router";
import type { OwnFeelProps } from "../components/feel/own-feel";
import { ask } from "../components/feel/use-answer.ts";
import { useLate } from "../components/late.ts";
import type { Trait } from "../feel/atlas.server.ts";
import { pause, resume } from "../texts/atlas.ts";
import { answerMissing, backToGame, gameplay, gameNotDescribed } from "../texts/fits.ts";
import { Sprite } from "./sign";
import "./entrance.css";

type Props = Pick<OwnFeelProps, "game" | "match" | "sign"> & {
  stage: HTMLElement;
  open: boolean;
  opener: RefObject<HTMLElement | null>;
};
const inside = () => import("./inside");

/** The entrance has the game's own art and a single sign. Only opening it
 * loads the map, the groups of words and their controls. */
export default function Entrance({ game, match, stage, opener, sign, open }: Props) {
  const { pathname, search, state } = useLocation();
  const navigate = useNavigate();
  const { Part, bring } = useLate(inside);
  const [words, setWords] = useState<Trait[] | null>();
  const cache = useRef<Trait[]>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const page = stage.closest(".page");
  const scene = page?.querySelector<HTMLImageElement>(".scene-picture img")?.currentSrc;
  const art = scene || page?.querySelector<HTMLImageElement>(".game-cover img")?.currentSrc;

  // The way back takes a moment. A second press meanwhile would leave the game, too.
  const leaving = useRef(false);
  function leave() {
    if (leaving.current) return;
    leaving.current = true;
    if (typeof state?.atlas === "string") void navigate(-1);
    else void navigate({ pathname, search }, { preventScrollReset: true, replace: true, state });
  }

  useLayoutEffect(() => {
    const modal = dialog.current;
    if (!open || !modal) return;
    const element = opener.current ?? stage.querySelector<HTMLButtonElement>(".gp-dive");
    const control = new AbortController();
    leaving.current = false;
    modal.showModal();
    const data = cache.current ? { words: cache.current } : ask<{ words: Trait[] }>("/feel/atlas/" + game.id, control.signal);
    void Promise.all([bring(), data]).then(([loaded, answer]) => {
      if (control.signal.aborted) return;
      cache.current = answer?.words ?? null;
      setWords(loaded ? cache.current : null);
    });
    return () => {
      control.abort();
      modal.close();
      setWords(undefined);
      element?.focus({ preventScroll: true });
    };
  }, [open, game.id, stage, bring, opener]);

  return (
    <>
      {art && <img className="at-back" src={art} alt="" data-cover={!scene || undefined} />}
      <Spotlight stage={stage} sign={sign} open={open} />
      {open &&
        createPortal(
          <dialog
            ref={dialog}
            className={Part && words?.length ? "gp-deep" : "atlas-opening"}
            aria-label={game.name + " · " + gameplay}
            onCancel={(event) => {
              event.preventDefault();
              leave();
            }}
          >
            {Part && words?.length ? (
              <Part game={game} match={match} words={words} start={state?.atlas} close={leave} />
            ) : (
              <>
                <output>{words === null ? answerMissing : words?.length === 0 ? gameNotDescribed : gameplay + " …"}</output>
                <button onClick={leave} aria-label={backToGame}>
                  ×
                </button>
              </>
            )}
          </dialog>,
          document.body,
        )}
    </>
  );
}

type Word = HTMLAnchorElement;
function another(visible: Word[], previous?: Word) {
  const group = previous?.closest("[data-land]");
  const otherAreas = visible.filter((word) => !group?.contains(word));
  const options = otherAreas.length ? otherAreas : visible.filter((word) => word !== previous);
  return options[Math.floor(Math.random() * options.length)];
}

/** Animate only the underline and one small canvas. Keep the real links
 * in place for the keyboard and for a return from Atlas. */
function Spotlight({ stage, sign, open }: Pick<Props, "stage" | "sign" | "open">) {
  const [visible, setVisible] = useState<Word[]>([]);
  const [active, choose] = useState<Word>();
  const [inView, see] = useState(false);
  const [paused, stop] = useState(false);
  const [held, hold] = useState(false);
  const play = inView && !open && !paused;
  const slot = stage.querySelector(".at-mascot");

  useLayoutEffect(() => {
    const resize = new ResizeObserver(() => {
      const shown = Array.from(stage.querySelectorAll<Word>("a[data-sign]")).filter((a) => a.offsetWidth);
      setVisible(shown);
      choose((old) => (old && shown.includes(old) ? old : another(shown)));
    });
    resize.observe(stage);
    let intersects = false;
    const visibility = () => see(intersects && !document.hidden);
    const watch = new IntersectionObserver(([hit]) => {
      intersects = !!hit?.isIntersecting;
      visibility();
    });
    watch.observe(stage);
    document.addEventListener("visibilitychange", visibility);
    return () => {
      watch.disconnect();
      resize.disconnect();
      document.removeEventListener("visibilitychange", visibility);
    };
  }, [stage]);

  useEffect(() => {
    function point(target: Element) {
      const group = target.closest("[data-land]");
      const word = target.closest<Word>("a[data-sign]") ?? visible.find((item) => group?.contains(item));
      hold(!!word);
      if (word) choose(word);
    }
    function select(event: Event) {
      if (event instanceof PointerEvent && event.pointerType === "touch") return;
      if (event.target instanceof Element) point(event.target);
    }
    const focused = stage.querySelector(":focus");
    if (focused) point(focused);
    const release = () => hold(false);
    stage.addEventListener("pointerover", select);
    stage.addEventListener("focusin", select);
    stage.addEventListener("pointerleave", release);
    stage.addEventListener("focusout", release);
    return () => {
      stage.removeEventListener("pointerover", select);
      stage.removeEventListener("focusin", select);
      stage.removeEventListener("pointerleave", release);
      stage.removeEventListener("focusout", release);
    };
  }, [stage, visible]);

  const rotate = visible.length > 1;
  return (
    <>
      {slot && createPortal(<Sprite key={active && visible.indexOf(active)} name={active?.dataset.sign ?? sign} play={play} />, slot)}
      {rotate && (
        <button type="button" className="at-pause" aria-label={paused ? resume : pause} onClick={() => stop(!paused)}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path fill="currentColor" d={paused ? "M3 2L14 8L3 14Z" : "M3 2h3v12H3zM10 2h3v12h-3z"} />
          </svg>
        </button>
      )}
      {active &&
        rotate &&
        createPortal(
          <span className="at-clock" aria-hidden="true">
            <span style={{ animationPlayState: play && !held ? "running" : "paused" }} onAnimationEnd={() => choose(another(visible, active))} />
          </span>,
          active,
        )}
    </>
  );
}
