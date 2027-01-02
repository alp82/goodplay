import { useLayoutEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { useIsAsleep } from "../../back/pages";
import type { OwnMatch } from "../../taste/answers.server.ts";
import { useIsHere } from "../../taste/store.ts";
import { again } from "../again.ts";
import { useLate } from "../late.ts";
import { type Side, withSide } from "../../../core/catalog/query.ts";
import { AREA } from "../../feel/areas.ts";
import type { FeltWord, OwnArea } from "../../feel/own-areas.server.ts";
import { EMPTY_MIX, mixPath } from "../../feel/query.ts";
import { wordPath } from "../../word-planet/groups.ts";
import { Icon } from "../icons";
import { useSide } from "../side";
import { colorOf, Sign } from "./area";
import { staysHere } from "./press.ts";
import { noteEvent } from "../../insight.ts";
import "../../atlas/entry.css";
import * as say from "../../texts/fits.ts";

export interface OwnFeelProps {
  game: { id: number; name: string; coverImageId: string | null; scene: { imageId: string } | null };
  areas: OwnArea[];
  count: number;
  sign: string;
  match?: OwnMatch | null;
}

const load = again(() => import("../../atlas/entrance"));

/** One entry in this tab, however far someone goes inside Atlas. Only the
 * hash travels with a shared link. The short words still work without JS. */
export function OwnFeel({ game, areas, match, count, sign }: OwnFeelProps) {
  const side = useSide();
  const here = useIsHere();
  const asleep = useIsAsleep();
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const open = here && !asleep && hash === "#atlas";
  const { Part: Entrance, bring } = useLate(load);
  const [stage, mount] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!stage || !here || asleep || Entrance) return;
    if (open) {
      void bring();
      return;
    }
    const watch = new IntersectionObserver(([hit]) => {
      if (!hit?.isIntersecting) return;
      watch.disconnect();
      void bring();
    });
    watch.observe(stage);
    return () => watch.disconnect();
  }, [here, asleep, Entrance, open, bring, stage]);
  const from = useRef<HTMLElement>(null);

  function enter(element: HTMLElement, atlas = "") {
    from.current = element;
    stage?.setAttribute("data-in-flight", "");
    noteEvent("atlas_opened", { from: atlas.startsWith("area:") ? "area" : atlas ? "word" : "dive" });
    void navigate({ pathname, search, hash: "#atlas" }, { preventScrollReset: true, state: { ...state, atlas } });
  }
  const { yours = [], off = [] } = match ?? {};
  return (
    <section id="traits" ref={mount} className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="visually-hidden">
        {say.gameplay}
      </h2>
      <button className="gp-dive" aria-label={say.gameplay + " " + say.explore(count)} aria-haspopup="dialog" onClick={(e) => enter(e.currentTarget)}>
        <span className="at-call">
          <strong>{say.gameplay}</strong>{" "}
          <span>
            {say.explore(count)} <i aria-hidden="true">↗</i>
          </span>
        </span>
        <span className="at-mascot" />
      </button>
      {areas.length > 0 && (
        <ul className="own-areas">
          {areas.map(({ area, words }) => (
            <li data-land={area} key={area} style={colorOf(area)}>
              {area && (
                <h3>
                  <button aria-haspopup="dialog" onClick={(e) => enter(e.currentTarget, "area:" + area)}>
                    <span>
                      <Sign area={area} />
                      {AREA[area].name} <i aria-hidden="true">›</i>
                    </span>
                  </button>
                </h3>
              )}
              <ul>
                {words.map((word, index) => (
                  <li key={word.key} data-long={word.text.length > (index === 0 ? FIRST_LINE : LINE) || undefined}>
                    <Link
                      data-sign={word.sign}
                      to={allWith(word, side)}
                      aria-haspopup="dialog"
                      onClick={(event) => {
                        if (!staysHere(event)) return;
                        event.preventDefault();
                        enter(event.currentTarget, word.key);
                      }}
                      data-stop=""
                    >
                      <span>{word.text}</span>
                      {off.includes(word.key) ? <Mark kind="off" /> : yours.includes(word.key) && <Mark kind="yours" />}
                    </Link>
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
      )}
      {here && !asleep && stage && Entrance && <Entrance game={game} match={match} stage={stage} sign={sign} open={open} opener={from} />}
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
