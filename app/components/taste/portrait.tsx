import { type CSSProperties, type ToggleEvent, useId, useRef } from "react";
import type { Leaning } from "../../../core/taste/verdicts.ts";
import type { Portrait, SmallGame, TasteWord } from "../../taste/answers.server.ts";
import { leanOn } from "../../taste/store.ts";
import { portraitText } from "../../taste/words.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";

/** So many covers stand for a kind of game. */
const COVERS = 3;

interface PortraitProps {
  portrait: Portrait;
  /** Which kind of game the wall is kept to. */
  kind: number | null;
  onKind: (kind: number | null) => void;
}

/**
 * What Goodplay has understood, in the big words of the search by feel. Who
 * loves two kinds of games gets two lines, because the middle of cozy farms
 * and horror is nothing that anybody wants. Every word can be corrected.
 */
export function OwnPortrait({ portrait, kind, onKind }: PortraitProps) {
  const { kinds, alone, against, corrected } = portrait;
  const own = new Map(corrected.map((word) => [word.key, word.leaning]));
  const shown = new Set(kinds.flatMap(({ words }) => words.map(({ key }) => key)));
  const wanted = corrected.filter(({ key, leaning }) => leaning === "for" && !shown.has(key));
  const struck = [...against, ...corrected.filter(({ key, leaning }) => leaning === "against" && !against.some((word) => word.key === key))];
  return (
    <div className="portrait">
      <h1 className="visually-hidden">{portraitText(portrait)}</h1>
      <ul>
        {kinds.map(({ words, games }, index) => (
          <li key={games[0]?.id ?? index} className="kind" data-away={(kind !== null && kind !== index) || undefined} style={{ "--line": index } as CSSProperties}>
            <span className="lead" aria-hidden="true">
              {index === 0 ? "You go for" : "and for"}
            </span>
            {words.map((word) => (
              <TraitWord key={word.key} word={word} leaning={own.get(word.key)} />
            ))}
            {words.length === 0 && <span className="lead">games like these:</span>}
            <KindGames games={games} chosen={kind === index} alone={kinds.length < 2} onChoose={() => onKind(kind === index ? null : index)} />
          </li>
        ))}
        {(wanted.length > 0 || kinds.length === 0) && (
          <li className="kind" style={{ "--line": kinds.length } as CSSProperties}>
            <span className="lead" aria-hidden="true">
              {kinds.length > 0 ? "and for" : wanted.length > 0 ? "You go for" : "You go for games like these:"}
            </span>
            {wanted.map((word) => (
              <TraitWord key={word.key} word={word} leaning="for" />
            ))}
            {kinds.length === 0 && <KindGames games={alone} chosen={false} alone onChoose={() => {}} />}
          </li>
        )}
        {struck.length > 0 && (
          <li className="kind off" style={{ "--line": kinds.length + 1 } as CSSProperties}>
            <span className="lead">but not for</span>
            {struck.map((word) => (
              <TraitWord key={word.key} word={word} leaning={own.get(word.key)} off />
            ))}
          </li>
        )}
      </ul>
    </div>
  );
}

const LEANS: { leaning: Leaning; text: string; icon: "heart" | "check" | "close" }[] = [
  { leaning: "for", text: "I go for it", icon: "heart" },
  { leaning: "either", text: "I don’t mind it", icon: "check" },
  { leaning: "against", text: "It puts me off", icon: "close" },
];

/** A trait in the portrait. The bigger the word, the more it stands out. A press asks whether it is right. */
function TraitWord({ word, leaning, off = false }: { word: TasteWord; leaning: Leaning | undefined; off?: boolean }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const place = (event: ToggleEvent<HTMLDivElement>) => {
    const { left, bottom } = button.current!.getBoundingClientRect();
    event.currentTarget.style.setProperty("--from", `${left}px`);
    event.currentTarget.style.setProperty("--below", `${bottom + scrollY}px`);
  };
  const correct = (to: Leaning | null) => {
    panel.current!.hidePopover();
    leanOn(word, to);
  };
  return (
    <span className="trait" style={{ "--much": Math.min(1, Math.max(0, word.much)) } as CSSProperties} data-off={off || undefined} data-own={leaning}>
      <button ref={button} type="button" popoverTarget={id} aria-label={`${word.text}: is that right?`} data-stop="">
        {word.text}
      </button>
      <div ref={panel} id={id} popover="auto" className="panel trait-panel" onBeforeToggle={place}>
        <p>
          <b>{word.text}</b> <span>{leaning ? "You said so yourself." : off ? "It keeps coming up in games that weren’t for you." : "The games you loved have more of it than most."}</span>
        </p>
        <div>
          {LEANS.map(({ leaning: to, text, icon }) => (
            <button key={to} type="button" data-leaning={to} aria-pressed={leaning === to} onClick={() => correct(leaning === to ? null : to)}>
              <Icon name={icon} />
              {text}
            </button>
          ))}
        </div>
        {leaning && (
          <button type="button" className="link" onClick={() => correct(null)}>
            Go by my games again
          </button>
        )}
      </div>
    </span>
  );
}

/** The games that a line comes from. A press keeps the wall to that kind of game. */
function KindGames({ games, chosen, alone, onChoose }: { games: SmallGame[]; chosen: boolean; alone: boolean; onChoose: () => void }) {
  const covers = games.filter(({ coverImageId }) => coverImageId).slice(0, COVERS);
  const names = games.map(({ name }) => name).join(", ");
  const text = (
    <>
      <span className="kind-covers">
        {covers.map(({ id, coverImageId }) => (
          <img key={id} src={coverAddress(coverImageId!)} alt="" />
        ))}
      </span>
      {!alone && (chosen ? "All kinds" : "Only this kind")}
    </>
  );
  // With one kind of game there is nothing to choose.
  if (alone) return <span className="kind-games" title={names}>{text}</span>;
  return (
    <button type="button" className="kind-games" title={names} aria-pressed={chosen} aria-label={`Only games of this kind, such as ${games[0]?.name}`} onClick={onChoose} data-stop="">
      {text}
    </button>
  );
}
