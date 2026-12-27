import type { GamePage } from "../../core/catalog/game.ts";
import { Icon } from "./icons";
import { MadeUp } from "./score";
import * as say from "../texts/game.ts";

/** So many fill three rows beside the cover and stay below one screen of a phone. */
const FIRST = 12;

/** What single magazines and sites gave a game, on their own scales. */
export function Critics({ critics: { said, from } }: { critics: GamePage["critics"] }) {
  if (said.length === 0) return null;
  return (
    <section aria-labelledby="critics-heading" className="magazines" data-later="">
      <h3 id="critics-heading">
        {say.criticsEach}
        <MadeUp />
      </h3>
      <List critics={said.slice(0, FIRST)} />
      {said.length > FIRST && (
        <details>
          <summary>{say.more(said.length - FIRST)}</summary>
          <List critics={said.slice(FIRST)} />
        </details>
      )}
      <p className="source-credit">
        {say.from}{" "}
        {from.map(({ name, url }, index) => (
          <span key={name}>
            {index > 0 && say.and}
            <a href={url}>{name}</a>
          </span>
        ))}
      </p>
    </section>
  );
}

function List({ critics }: { critics: GamePage["critics"]["said"] }) {
  return (
    <ul>
      {critics.map(({ name, score, url }) => (
        <li key={name}>
          {url === null ? (
            <Said name={name} score={score} />
          ) : (
            <a href={url}>
              <Said name={name} score={score} />
              <Icon name="out" />
            </a>
          )}
        </li>
      ))}
    </ul>
  );
}

const Said = ({ name, score }: { name: string; score: string }) => (
  <>
    <strong>{score}</strong> <span>{name}</span>
  </>
);
