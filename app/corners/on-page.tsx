import { useLate } from "../components/late";
import { useEffect, useState } from "react";
import { labels } from "../texts/list-links";
import { Icon } from "../components/icons";
import "./on-page.css";
import { Pixels } from "../components/pixels";
import { useJustSaid, useOwnWords } from "../taste/store.ts";
import { shortOf } from "../taste/words.ts";
import type { Sayable } from "./held.ts";
import { useHasPlayed } from "./has-played.ts";
import { BY_KEY, type Corner, saidIn, wordsIn } from "./order.ts";
import { Sign } from "./sign";
import * as say from "../texts/fits.ts";

const memberships = () => import("../lists/membership");

/** The same signs on a game's own page, where there is room for all of them and their words. They stand beside its cover and never on it, because the cover leads back. */
export function SignsOnPage({ game }: { game: Sayable }) {
  const [included, mark] = useState(false);
  const { Part, bring } = useLate(memberships);
  useEffect(() => { void bring(); }, [bring]);
  const hasPlayed = useHasPlayed(useOwnWords(game.id).state);
  return (
    <fieldset className="page-signs" data-five={hasPlayed || undefined} data-say-page={game.id} data-name={game.name}>
      <legend className="visually-hidden">{say.youAndThis}</legend>
      <div className="page-signs-rows">
        <PageRow corner="right" included={included} game={game} hasPlayed={hasPlayed} />
        <PageRow corner="left" game={game} hasPlayed={hasPlayed} />
      </div>
      {Part && <Part id={game.id} mark={mark} />}
    </fieldset>
  );
}

function PageRow({ corner, game, hasPlayed, included }: { included?: boolean; corner: Corner; game: Sayable; hasPlayed: boolean }) {
  const said = saidIn(corner, useOwnWords(game.id));
  const just = useJustSaid(game.id, said);
  const [before] = useState(just);
  const isNew = just > 0 && just !== before;
  return (
    <span className="page-signs-row">
      {wordsIn(corner, hasPlayed).map((word) => (
        <Sign key={word} word={word} game={game} isSaid={said === word} isNew={said === word && isNew} hasTab>
          <small aria-hidden="true">{shortOf(word)} <kbd>{BY_KEY.indexOf(word) + 1}</kbd></small>
          {word === "loved" && said === word && isNew && <Pixels key={just} effect="love" />}
        </Sign>
      ))}
      {corner === "right" && (
        <button type="button" className="own-sign to-list" data-stop="" data-in={included || undefined} title={labels.add} aria-label={included ? labels.inList : labels.add}
          onClick={(event) => window.dispatchEvent(new CustomEvent("goodplay:add-to-list", {
            detail: { id: game.id, name: game.name, tile: event.currentTarget },
          }))}>
          <Icon name={included ? "check" : "plus"} />
          <small>{labels.short}</small>
        </button>
      )}
    </span>
  );
}
