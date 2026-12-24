import { type FocusEvent, type KeyboardEvent, useCallback, useId, useMemo, useRef, useState } from "react";
import type { loader } from "../../routes/feel-suggest";
import { type Amount, amongText, type Labels, leadOf, type Mix, opposite, sentence, withAmong, withGame, withWish } from "../../feel/query.ts";
import { useAnew } from "../../feel/anew.ts";
import { WORDS } from "../../feel/words.ts";
import { SmallCover } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { useSlash } from "../search-form";
import { keepInSight } from "./closing.ts";
import { useAnswer } from "./use-answer.ts";

interface FieldProps {
  mix: Mix;
  /** Nothing is asked for yet, so the field is the largest thing on the page. */
  alone: boolean;
  /** Something stands before it that could be the beginning. */
  isSecond?: boolean;
  /** What to add, and what to call the words that are new to the page. The search may have changed since `mix`, so it says what changes and not what comes out. */
  onChange: (change: (mix: Mix) => Mix, labels?: Labels) => void;
  onBackspace: () => void;
}

type Found =
  | { kind: "game"; id: number; name: string; year: number | null; cover: string | null; known: boolean }
  | { kind: "word"; key: string; text: string; within: string | null; amount: Amount }
  | { kind: "sentence"; text: string; lead: string; add: (mix: Mix) => Mix; labels: Labels };
type Suggestions = Awaited<ReturnType<typeof loader>> | null | undefined;

/** So long somebody has to stop typing before the server is asked, in milliseconds. */
const PAUSE = 90;

/** The end of the sentence, where somebody can go on in their own words: a game, a feeling, or anything that a game can have. */
export function Field({ mix, alone, isSecond = false, onChange, onBackspace }: FieldProps) {
  const [text, setText] = useState("");
  const [open, setOpen] = useState(false);
  const field = useRef<HTMLLIElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useSlash(input);
  useAnew(() => setText(""));
  const list = useRef<HTMLUListElement>(null);
  const show = useCallback((found: HTMLUListElement | null) => {
    list.current = found;
    if (found) keepInSight(found);
  }, []);
  const status = useId();
  const { answer: data, hurry } = useAnswer<Awaited<ReturnType<typeof loader>>>(text.trim().length < 2 ? null : `/feel/suggest?q=${encodeURIComponent(text)}`, PAUSE);

  const found = useMemo(() => (text.trim() ? findAll(text, mix, data) : []), [text, mix, data]);
  const compared = mix.like.length > 0;
  const shown = open && text.trim() !== "";

  const take = (one: Found | undefined) => {
    if (!one || (one.kind === "game" && !one.known)) return;
    if (one.kind === "game") onChange((to) => withGame(to, one.id));
    else if (one.kind === "word") onChange((to) => withWish(to, { key: one.key, amount: one.amount }), { [one.key]: one.text });
    else onChange(one.add, one.labels);
    setText("");
    input.current!.focus();
  };
  /** What stands in the list may still be for a few letters less, and nobody should have to wait for the rest. */
  const takeFirst = async () => {
    const first = firstOf(found);
    const isTheWord = first?.kind === "word" && first.text.toLowerCase() === text.trim().toLowerCase();
    if (isTheWord || data === null || data?.text === text.trim()) return take(first);
    const answer = await hurry();
    if (answer !== undefined) take(firstOf(findAll(text, mix, answer)));
  };
  const leave = (event: FocusEvent) => setOpen(field.current!.contains(event.relatedTarget));
  /** The arrow keys go from the field into the list and back, and whoever goes on typing is in the field again. */
  const press = (event: KeyboardEvent) => {
    const rows = [...(list.current?.querySelectorAll<HTMLElement>("button:not(:disabled)") ?? [])];
    const at = rows.indexOf(document.activeElement as HTMLElement);
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (rows.length === 0) return;
      event.preventDefault();
      const next = at + (event.key === "ArrowDown" ? 1 : -1);
      (next < -1 ? rows.at(-1)! : (rows[next] ?? input.current!)).focus();
    } else if (event.key === "Escape") {
      setText("");
      input.current!.focus();
    } else if (at < 0 && event.key === "Enter") {
      event.preventDefault();
      void takeFirst();
    } else if (at < 0 && event.key === "Backspace" && text === "") {
      onBackspace();
    } else if (at >= 0 && (event.key === "Backspace" || (event.key.length === 1 && event.key !== " ")) && !event.ctrlKey && !event.metaKey && !event.altKey) {
      input.current!.focus();
    }
  };

  return (
    <li ref={field} className="field" data-alone={alone || undefined}>
      <input
        ref={input}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setOpen(true);
        }}
        onKeyDown={press}
        onFocus={() => setOpen(true)}
        onBlur={leave}
        placeholder={!alone ? "and …" : isSecond ? "or a game, a feeling, a word" : "A game, a feeling, a word"}
        aria-label={alone ? "A game you love, a feeling, or a word" : "Add a game, a feeling or a word"}
        aria-describedby={status}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={100}
        enterKeyHint="done"
        data-stop=""
      />
      <output id={status} className="visually-hidden">
        {shown && found.length > 0 && `${found.length} ${found.length === 1 ? "suggestion" : "suggestions"} below. Enter takes ${textOf(found[0]!, compared)}.`}
      </output>
      {shown && (
        <ul ref={show} className="found" aria-label="What this could be">
          {found.map((one) => (
            <li key={one.kind === "word" ? one.key : one.kind === "game" ? one.id : "sentence"}>
              <button
                type="button"
                disabled={one.kind === "game" && !one.known}
                onKeyDown={press}
                onBlur={leave}
                // The field keeps the focus, and with it a phone keeps its keyboard.
                onPointerDown={(event) => event.preventDefault()}
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => take(one)}
                data-stop=""
              >
                <FoundRow one={one} compared={compared} />
              </button>
            </li>
          ))}
          {found.length === 0 && <li className="found-none">{data === null ? "The answer didn’t arrive." : data?.text === text.trim() ? "No game and no word for this. Try another." : "Looking …"}</li>}
        </ul>
      )}
    </li>
  );
}

function FoundRow({ one, compared }: { one: Found; compared: boolean }) {
  if (one.kind === "game") {
    return (
      <>
        <span className="found-cover">{one.cover && <SmallCover imageId={one.cover} width={36} height={48} />}</span>
        <span className="found-text">
          <small>{one.known ? "like" : "nobody has described its feel yet"}</small>
          <b>
            <Name>{one.name}</Name> {one.year && <i>{one.year}</i>}
          </b>
        </span>
      </>
    );
  }
  const small = one.kind === "sentence" ? [one.lead] : [leadOf(one, compared), one.within?.toLowerCase()].filter(Boolean);
  return (
    <>
      <span className="found-sign">
        <Icon name={one.kind === "sentence" ? "next" : ({ never: "never", less: "minus", more: "plus", lots: "plus" } as const)[one.amount]} />
      </span>
      <span className="found-text">
        {small.length > 0 && <small>{small.join(", ")}</small>}
        <b>{one.text}</b>
      </span>
    </>
  );
}

function textOf(one: Found, compared: boolean): string {
  if (one.kind === "game") return `like ${one.name}`;
  return one.kind === "sentence" ? `${one.lead}: ${one.text}` : `${leadOf(one, compared)} ${one.text}`.trim();
}

const AGAINST = /^(no|not|never|without|less|fewer|little)\s+/i;
const FILLERS = /^(?:more|a lot of|lots of|with|something|very|an?|the)\s+/i;
const MOST = 7;
const MOST_LEFT = 3;

/** Words are known in the browser, so they are there with the first letter. Games and sentences follow. */
function findAll(typed: string, mix: Mix, data: Suggestions): Found[] {
  const against = AGAINST.exec(typed.trim())?.[1]?.toLowerCase();
  const amount: Amount = !against ? "more" : /less|fewer|little/.test(against) ? "less" : "never";
  const text = typed.trim().replace(AGAINST, "").replace(FILLERS, "").toLowerCase();
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const words = [...WORDS.values()]
    .map((word) => ({ word, fits: asked.has(word.key) ? 0 : quality(text, word.text.toLowerCase(), word.also) }))
    .filter(({ fits }) => fits > 0)
    .toSorted((a, b) => b.fits - a.fits)
    .slice(0, 5)
    .map(({ word }) => ({ kind: "word" as const, key: word.key, text: word.text, within: null, amount }));
  const there = new Set(words.map(({ key }) => key));
  // The answer may still be the one for a few letters less.
  const isCurrent = data?.text === typed.trim();
  const others = (data?.aspects ?? [])
    .filter(({ address, label }) => !there.has(address) && !asked.has(address) && (isCurrent || label.toLowerCase().includes(text)))
    .map(({ address, label, within, turn }): Found => {
      const own = WORDS.get(address);
      return { kind: "word", key: address, text: own?.text ?? label.toLowerCase(), within: own ? null : within, amount: turn === "less" ? opposite(amount) : amount };
    });
  const games = (data?.games ?? []).map(({ id, name, releaseYear, coverImageId, known }) => ({ kind: "game" as const, id, name, year: releaseYear, cover: coverImageId, known }));
  // Whoever types "guns" means guns, although a game is called "Guns up".
  const isWord = words[0]?.text.toLowerCase() === text;
  const isGame = /^(?:games? )?like /i.test(typed) || (!isWord && words.length < 2 && games.some(({ known, name }) => known && name.toLowerCase().startsWith(text)));
  const whole = isCurrent ? data.sentence : null;
  return [...(whole ? [inOne(whole, mix)] : []), ...(isGame ? [...games, ...words, ...others] : [...words.slice(0, 4), ...others.slice(0, words.length > 2 ? 1 : 3), ...games.slice(0, 4), ...others])]
    // Two traits can have the same word. The broader one comes first.
    .filter((one, index, all) => all.findIndex((other) => other === one || (one.kind === "word" && other.kind === "word" && other.text === one.text)) === index)
    .slice(0, MOST);
}

/** A whole sentence as one thing to take. Words that nothing fits are named, up to a few. */
function inOne({ like, wishes, among, platform, left }: NonNullable<NonNullable<Suggestions>["sentence"]>, mix: Mix): Found {
  const labels = Object.fromEntries(wishes.map(({ key, label }) => [key, label]));
  const add = (to: Mix) => wishes.reduce((sum, { key, amount }) => withWish(sum, { key, amount }), like.reduce((sum, { id }) => withGame(sum, id), to));
  const says = sentence(add({ ...mix, like: [], wishes: [] }), like.map(({ name }) => name), labels);
  const all = says ? "all of it" : "only games";
  const lead = left.length === 0 ? all : left.length > MOST_LEFT ? "part of it" : `all but ${left.join(" ")}`;
  return { kind: "sentence", lead, text: [says, amongText(among, platform)].filter(Boolean).join(", "), add: (to) => withAmong(add(to), among), labels };
}

const firstOf = (found: Found[]) => found.find((one) => one.kind !== "game" || one.known);

/** How well a word fits to the typed letters, from 0 for not at all to 4 for the word itself. */
function quality(text: string, word: string, also: string): number {
  if (text.length === 0) return 0;
  if (word === text || also.split(" ").includes(text)) return 4;
  const bare = word.replace(/^(?:in|on|at|as|with|by|among|under|for|inside|to|a|an|the)\s+(?:an?|the)?\s*/, "");
  if (bare.startsWith(text)) return 3;
  if (` ${word}`.includes(` ${text}`)) return 2.5;
  return ` ${also}`.includes(` ${text}`) ? 2 : 0;
}
