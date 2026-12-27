import { type CSSProperties, useState } from "react";
import { areaOf } from "../../feel/areas.ts";
import type { Idea } from "../../feel/ideas.server.ts";
import { type Labels, type Wish, wishText, wordFor } from "../../feel/query.ts";
import { Icon } from "../icons";
import { colorOf } from "./area";
import { flyFrom } from "./flow";
import * as say from "../../texts/feel.ts";

const SIGN = { lots: "plus", more: "plus", less: "minus", never: "never" } as const;

interface IdeasProps {
  /** The search that these ideas belong to. Another one begins with the first row again. */
  search: string;
  rows: Idea[][];
  compared: boolean;
  labels: Labels;
  onTake: (wish: Wish) => void;
  /** Somebody looks at an idea. The wall shows what it would do. */
  onPoint: (idea: Idea | null) => void;
}

/** A few changes that make sense now, in one quiet row: a sign for more or less of it, and the word. */
export function Ideas({ search, rows, compared, labels, onTake, onPoint }: IdeasProps) {
  const [turned, setTurned] = useState({ search, times: 0 });
  const at = turned.search === search ? turned.times % rows.length : 0;
  if (rows.length === 0) return null;
  return (
    <div className="word-ideas">
      <ul aria-label={say.ideas} onPointerLeave={() => onPoint(null)}>
        {rows[at]!.map((idea, index) => (
          // By its place, so that the keyboard stays there when the next ideas come.
          <li key={index} style={{ ...colorOf(areaOf(idea.key)), "--index": index } as CSSProperties}>
            <button
              type="button"
              data-amount={idea.amount}
              data-stop=""
              aria-label={wishText(idea, compared, labels)}
              // Only a real movement counts. New ideas may come up under a mouse that rests.
              onPointerMove={(event) => event.pointerType === "mouse" && (event.movementX !== 0 || event.movementY !== 0) && onPoint(idea)}
              onFocus={() => onPoint(idea)}
              onBlur={() => onPoint(null)}
              onClick={(event) => {
                flyFrom(idea.key, event.currentTarget);
                onPoint(null);
                onTake({ key: idea.key, amount: idea.amount });
              }}
            >
              <span key={idea.key}>
                <Icon name={SIGN[idea.amount]} />
                {wordFor(idea.key, labels)}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {rows.length > 1 && (
        <button type="button" onClick={() => setTurned({ search, times: at + 1 })} aria-label={say.otherIdeas} title={say.otherIdeas} data-stop="">
          <Icon name="again" />
        </button>
      )}
    </div>
  );
}
