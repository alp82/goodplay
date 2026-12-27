import type { ReactNode } from "react";
import { ENOUGH_LOVED } from "../../../core/taste/verdicts.ts";
import { useTaste } from "../../taste/store.ts";
import { YOU_LOVED } from "../../taste/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { Pixels } from "../pixels";
import { Opened } from "./shelf-opened";
import * as say from "../../texts/taste.tsx";
import { inDigits } from "../../../core/language.ts";

interface ShelfProps {
  /** The loved games, the last one at the end. */
  loved: number[];
  counted: number;
  waiting: number[] | undefined;
  covers: ReadonlyMap<number, string | null>;
  /** So many of them stand there at most while it is closed. */
  most: number;
  /** What lay there when it was opened. Null while it is closed. */
  opened: number[] | null;
  /** Opens it, or closes it again. */
  onTurn: () => void;
  /** The field for another game, where it stands here. */
  children: ReactNode;
}

/** What somebody loved, as a shelf that never gets higher. A press opens it, and all of them are there with their names, to look through and to change. */
export function Shelf({ loved, counted, waiting, covers, most, opened, onTurn, children }: ShelfProps) {
  const { step } = useTaste();
  const isOpen = opened !== null;
  const shown = loved.slice(-most);
  return (
    <section className="shelf" data-open={isOpen || undefined}>
      <h2>
        <button type="button" aria-expanded={isOpen} disabled={!isOpen && loved.length === 0} onClick={onTurn} data-stop="">
          <Icon name="heart" />
          {YOU_LOVED} <small>{loved.length > 0 && inDigits(loved.length)}</small>
          <Icon name="down" />
        </button>
      </h2>
      <output className="visually-hidden">{say.shelf(Math.min(ENOUGH_LOVED, counted), ENOUGH_LOVED)}</output>
      <div className="pile">
        {/* Three places, and one more for each game after that. */}
        {Array.from({ length: Math.max(ENOUGH_LOVED, shown.length) }, (_, at) => {
          const id = shown[at];
          const cover = covers.get(id ?? 0);
          /** It is flying here right now. */
          const comes = step?.verdict === "loved" && step.game === id;
          return (
            <span key={id ?? `free ${at}`} className="slot" title={id && waiting?.includes(id) ? say.notDescribed : undefined} data-stands={id} data-next={at === shown.length || undefined} data-comes={comes || undefined}>
              {cover ? <SmallCover imageId={cover} /> : <Icon name="heart" />}
              {comes && <Pixels key={step.number} effect="love" />}
            </span>
          );
        })}
      </div>
      {children}
      {opened && <Opened were={opened} loved={loved} covers={covers} />}
    </section>
  );
}
