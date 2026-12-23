import type { CSSProperties } from "react";
import { Link } from "react-router";
import type { FeltAspect, GameFeel } from "../../../core/feel/index.ts";
import { EMPTY_MIX, mixPath } from "../../feel/query.ts";
import { WORDS } from "../../feel/words.ts";
import { Icon } from "../icons";
import { useSide } from "../side";

/** How big a word stands, by its place among the most telling ones. */
const SIZES = [4, 3, 3, 2, 2, 2];

/**
 * What makes a game what it is, to be read in three seconds: a few words, the
 * most telling one the biggest. Each of them leads to the games that share it.
 */
export function OwnFeel({ game, feel }: { game: { id: number; name: string }; feel: GameFeel }) {
  const side = useSide();
  if (feel.essence.length === 0) return null;
  return (
    <section className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="own-feel-head">
        What it feels like
      </h2>
      <ul>
        {feel.essence.map((aspect, index) => {
          const word = wordOf(aspect);
          return (
            <li key={aspect.address} data-size={SIZES[index]} style={{ "--letters": word.length } as CSSProperties}>
              <Link to={mixPath({ ...EMPTY_MIX, wishes: [{ key: aspect.address, amount: "lots" }] }, { side })} title={`Games with a lot of ${word}`}>
                {word}
              </Link>
            </li>
          );
        })}
      </ul>
      <p>
        <Link to={mixPath({ ...EMPTY_MIX, like: [game.id] }, { side })} className="button">
          Find games that feel like this
          <Icon name="next" />
        </Link>
        <span>Then turn it: more of one thing, less of another.</span>
      </p>
    </section>
  );
}

const wordOf = ({ address, label }: FeltAspect) => WORDS.get(address)?.text ?? label.toLowerCase();
