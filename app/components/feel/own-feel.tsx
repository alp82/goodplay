import { createPortal } from "react-dom";
import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useIsAsleep } from "../../back/pages";
import type { Trait } from "../../feel/atlas.server.ts";
import type { OwnMatch } from "../../taste/answers.server.ts";
import { useIsHere } from "../../taste/store.ts";
import { useLate } from "../late.ts";
import { ask } from "./use-answer.ts";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { AREA } from "../../feel/areas.ts";
import type { FeltWord, OwnArea } from "../../feel/own-areas.server.ts";
import { EMPTY_MIX, mixPath } from "../../feel/query.ts";
import { wordPath } from "../../word-planet/groups.ts";
import { Icon } from "../icons";
import { useSide } from "../side";
import { colorOf, Sign } from "./area";
import { staysHere } from "./press.ts";
import "../../atlas/entry.css";
import * as say from "../../texts/fits.ts";

interface OwnFeelProps {
  game: { id: number; name: string; coverImageId: string | null; scene: { imageId: string } | null };
  areas: OwnArea[];
  match?: OwnMatch | null;
}

const load = () => import("../../atlas/inside");

/** One entry in this tab, however far someone goes inside Atlas. Only the
 * hash travels with a shared link. The short words still work without JS. */
export function OwnFeel({ game, areas, match }: OwnFeelProps) {
  const side = useSide();
  const here = useIsHere();
  const asleep = useIsAsleep();
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const open = here && !asleep && hash === "#atlas";
  const { Part, bring } = useLate(load);
  const [traits, setTraits] = useState<Trait[] | null>();
  const cache = useRef<Trait[]>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const entry = useRef<HTMLButtonElement>(null);
  const from = useRef<HTMLElement>(null);

  function enter(element: HTMLElement, atlas = "") {
    from.current = element;
    void navigate({ pathname, search, hash: "#atlas" }, { preventScrollReset: true, state: { ...state, atlas } });
  }
  function leave() {
    if (typeof state?.atlas === "string") void navigate(-1);
    else void navigate({ pathname, search }, { preventScrollReset: true, replace: true, state });
  }

  // Measure a direct jump only after showModal, even on a repeat visit.
  useLayoutEffect(() => {
    if (!open) return;
    const modal = dialog.current!;
    const opener = from.current ?? entry.current;
    const control = new AbortController();
    modal.showModal();
    const data = cache.current ? { words: cache.current } : ask<{ words: Trait[] }>("/feel/atlas/" + game.id, control.signal);
    void Promise.all([bring(), data]).then(([loaded, answer]) => {
      if (control.signal.aborted) return;
      cache.current = answer?.words ?? null;
      setTraits(loaded ? cache.current : null);
    });
    return () => {
      control.abort();
      modal.close();
      setTraits(undefined);
      opener?.focus({ preventScroll: true });
    };
  }, [game.id, bring, open, cache, entry, from]);

  const { yours = [], off = [] } = match ?? {};
  return (
    <section className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="visually-hidden">
        {say.whatFeel}
      </h2>
      {areas.length > 0 && <ul className="own-areas">
        {areas.map(({ area, words }) => (
          <li key={area} style={colorOf(area)}>
            {area && (
              <h3>
                <Sign area={area} />
                {AREA[area].name}
              </h3>
            )}
            <ul>
              {words.map((word, index) => (
                <li key={word.key} data-long={word.text.length > (index === 0 ? FIRST_LINE : LINE) || undefined}>
                  <Link to={allWith(word, side)} aria-haspopup="dialog" onClick={(event) => {
                    if (!staysHere(event)) return;
                    event.preventDefault();
                    enter(event.currentTarget, word.key);
                  }} data-stop="">
                    <span>{word.text}</span>
                    {off.includes(word.key) ? <Mark kind="off" /> : yours.includes(word.key) && <Mark kind="yours" />}
                  </Link>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>}
      {here && <button className="gp-dive" ref={entry} aria-haspopup="dialog" onClick={(e) => enter(e.currentTarget)}>
        <i aria-hidden="true" />
        {say.explore} <span aria-hidden="true">↗</span>
      </button>}
      {open && createPortal(
        <dialog ref={dialog} className={Part && traits?.length ? "gp-deep" : "atlas-opening"} aria-label={game.name + " · " + say.whatFeel}
          onCancel={(event) => { event.preventDefault(); leave(); }}
          onClose={(event) => { if (!event.currentTarget.open) leave(); }}>
          {Part && traits?.length ? (
            <Part game={game} match={match} words={traits} start={state?.atlas} close={leave} />
          ) : (
            <>
              <output>{traits === undefined ? say.whatFeel + " …" : traits === null ? say.answerMissing : say.gameNotDescribed}</output>
              <button onClick={leave} aria-label={say.backToGame}>×</button>
            </>
          )}
        </dialog>, document.body,
      )}
    </section>
  );
}

/** So many letters stand on one line of a column on a phone: of the first word, which is bigger, and of the others. */
const [FIRST_LINE, LINE] = [18, 22];

/** To its place on the planet of words. One that isn't there leads to the search for it. */
const allWith = ({ key, slug }: FeltWord, side: Side) => (slug ? withSide(wordPath([slug]), side) : mixPath({ ...EMPTY_MIX, wishes: [{ key, amount: "lots" }] }, { side }));

/** The badge that a cover gets for the same: a heart, or a cross. */
function Mark({ kind }: { kind: "yours" | "off" }) {
  return (
    <span className="own-mark" data-kind={kind}>
      <Icon name={kind === "off" ? "close" : "heart"} />
      <span className="visually-hidden">{kind === "off" ? say.putsOff : say.goesFor}</span>
    </span>
  );
}
