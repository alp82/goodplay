import type { CSSProperties } from "react";
import { AREA, AREAS } from "../../feel/areas.ts";
import type { OwnWord } from "../../feel/own-areas.server.ts";
import { colorOf, Sign } from "./area";
import * as say from "../../texts/riddle.ts";

interface PlayCardProps {
  /** What is on it, once it lies face up. */
  word: OwnWord | null;
  /** Where it lies in its row. */
  place: number;
  /** How many others turn over before it. */
  after?: number;
  /** It lay there when the page opened, after "back" for example, and is no news. */
  still: boolean;
  onTurn: () => void;
}

/** A playing card. Its area gives it a color and a sign, like the suit of a real one, and the word is its value. */
export function PlayCard({ word, place, after = 0, still, onTurn }: PlayCardProps) {
  const text = word?.text.replace(/^with /, "") ?? "";
  return (
    <li className="play-card" style={{ ...colorOf(word?.area ?? null), "--index": place, "--after": after } as CSSProperties}>
      {/* It stays a button when it lies face up, so that the keyboard doesn't lose its place. */}
      <button type="button" onClick={onTurn} aria-disabled={word !== null || undefined} aria-label={word ? text : say.turnCard} data-stop="">
        <span className="play-body" key={word?.key} data-up={word !== null || undefined} data-still={still || undefined} aria-hidden="true">
          <span className="play-back">
            <span className="play-ring">
              {AREAS.map((area) => (
                <Sign key={area} area={area} />
              ))}
            </span>
          </span>
          {word?.area && (
            <span className="play-face">
              <span className="play-corner">
                <Sign area={word.area} />
                {AREA[word.area].name}
              </span>
              <b data-long={text.length > 11 || /[^\s-]{10}/.test(text) || undefined}>{text}</b>
              <Sign area={word.area} />
            </span>
          )}
        </span>
      </button>
    </li>
  );
}
