import { useState } from "react";
import { Pixels } from "../components/pixels";
import { useJustSaid, useOwnWords } from "../taste/store.ts";
import { shortOf } from "../taste/words.ts";
import type { Sayable } from "./held.ts";
import { BY_KEY, CORNERS, saidIn } from "./order.ts";
import { Sign } from "./sign";

/** The same signs on a game's own page, where there is room for all of them and their words. They stand beside its cover and never on it, because the cover leads back. */
export function SignsOnPage({ game }: { game: Sayable }) {
  return (
    <fieldset className="page-signs" data-say-page={game.id} data-name={game.name}>
      <legend className="visually-hidden">You and this game</legend>
      <div className="page-signs-rows">
        <PageRow corner="right" game={game} />
        <PageRow corner="left" game={game} />
      </div>
    </fieldset>
  );
}

function PageRow({ corner, game }: { corner: keyof typeof CORNERS; game: Sayable }) {
  const said = saidIn(corner, useOwnWords(game.id));
  const just = useJustSaid(game.id, said);
  const [before] = useState(just);
  const isNew = just > 0 && just !== before;
  return (
    <span className="page-signs-row">
      {CORNERS[corner].map((word) => (
        <Sign key={word} word={word} game={game} isSaid={said === word} isNew={said === word && isNew} hasTab>
          <small aria-hidden="true">{shortOf(word)} <kbd>{BY_KEY.indexOf(word) + 1}</kbd></small>
          {word === "loved" && said === word && isNew && <Pixels key={just} effect="love" />}
        </Sign>
      ))}
    </span>
  );
}
