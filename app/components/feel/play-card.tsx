import type { CSSProperties } from "react";
import { Link } from "react-router";
import { AREA, AREAS } from "../../feel/areas.ts";
import type { OwnWord } from "../../feel/own-words.server.ts";
import { Icon } from "../icons";
import { colorOf, Sign } from "./area";

interface PlayCardProps {
  /** What is on it, once it lies face up. */
  word: OwnWord | null;
  /** What its back says: the pile that it comes from. */
  back: string;
  index: number;
  /** The address with the next card of its pile. */
  to: string;
}

/** A playing card. Its area gives it a color and a sign, like the suit of a real one, and the word is its value. */
export function PlayCard({ word, back, index, to }: PlayCardProps) {
  return (
    <li className="play-card" style={{ ...colorOf(word?.area ?? null), "--index": index } as CSSProperties}>
      <Link to={to} replace preventScrollReset rel="nofollow" aria-label={word ? `${word.text}. Draw another card` : `Turn over ${back}`} data-stop="">
        <span className="play-body" key={word?.key} data-up={word !== null || undefined} aria-hidden="true">
          <span className="play-back">
            <span className="play-ring">
              {AREAS.map((area) => (
                <Sign key={area} area={area} />
              ))}
            </span>
            <b>{back}</b>
          </span>
          {word?.area && (
            <span className="play-face">
              <span className="play-corner">
                <Sign area={word.area} />
                {AREA[word.area].name}
              </span>
              <b data-long={word.text.length > 11 || undefined}>{word.text.replace(/^with /, "")}</b>
              <Sign area={word.area} />
              <span className="play-again">
                <Icon name="again" />
              </span>
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}
