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
 * What makes a game what it is, right below its name, to be read in three
 * seconds: a few words, the most telling one the biggest. Each of them leads
 * to the games that share it. Those that somebody goes for, and those that put
 * them off, wear the colors of their taste.
 */
export function OwnFeel({ game, feel, yours = [], off = [] }: { game: { id: number; name: string }; feel: GameFeel; yours?: string[]; off?: string[] }) {
  const side = useSide();
  if (feel.essence.length === 0) return null;
  return (
    <section className="own-feel" aria-labelledby="feel-heading">
      <h2 id="feel-heading" className="visually-hidden">
        What it feels like
      </h2>
      <ul>
        {feel.essence.map((aspect, index) => {
          const word = wordOf(aspect);
          const taste = off.includes(aspect.address) ? "off" : yours.includes(aspect.address) ? "yours" : undefined;
          return (
            <li key={aspect.address} data-size={SIZES[index]} data-taste={taste} style={{ "--letters": word.length + 1 } as CSSProperties}>
              <Link to={mixPath({ ...EMPTY_MIX, wishes: [{ key: aspect.address, amount: "lots" }] }, { side })} title={`Games with a lot of ${word}`}>
                {word}
                {taste && <span className="visually-hidden">{taste === "off" ? " (puts you off)" : " (you go for it)"}</span>}
              </Link>
              {index < feel.essence.length - 1 && <span className="comma">,</span>}{" "}
            </li>
          );
        })}
      </ul>
      <Link to={mixPath({ ...EMPTY_MIX, like: [game.id] }, { side })} className="feel-alike">
        Find games that feel like this
        <Icon name="next" />
      </Link>
    </section>
  );
}

const wordOf = ({ address, label }: FeltAspect) => WORDS.get(address)?.text ?? label.toLowerCase();
