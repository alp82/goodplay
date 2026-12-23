import { type KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { useFetcher } from "react-router";
import type { loader } from "../../routes/feel-suggest";
import { type Amount, type Mix, withGame, withWish } from "../../feel/query.ts";
import { WORDS } from "../../feel/words.ts";
import { coverAddress } from "../cover";
import { Icon } from "../icons";
import { Name } from "../name";
import { noteTouch } from "./flow";

interface FieldProps {
  mix: Mix;
  /** Nothing is asked for yet, so the field is the largest thing on the page. */
  alone: boolean;
  onChange: (mix: Mix) => void;
  onBackspace: () => void;
}

type Found =
  | { kind: "game"; id: number; name: string; year: number | null; cover: string | null; known: boolean }
  | { kind: "word"; key: string; text: string; within: string | null; amount: Amount }
  | { kind: "sentence"; text: string; mix: Mix };

/** The end of the sentence, where somebody can go on in their own words: a game, a feeling, or anything that a game can have. */
export function Field({ mix, alone, onChange, onBackspace }: FieldProps) {
  const [text, setText] = useState("");
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const list = useId();
  const { data, load } = useFetcher<typeof loader>();
  useEffect(() => {
    if (text.trim().length < 2) return;
    const wait = setTimeout(() => load(`/feel/suggest?q=${encodeURIComponent(text)}`), 90);
    return () => clearTimeout(wait);
  }, [text, load]);

  const found = useMemo(() => (text.trim() ? findAll(text, mix, data) : []), [text, mix, data]);
  const chosen = Math.min(at, found.length - 1);

  const take = (one: Found | undefined) => {
    if (!one || (one.kind === "game" && !one.known)) return;
    if (one.kind === "game") onChange(withGame(mix, one.id));
    else if (one.kind === "word") onChange(withWish(mix, { key: one.key, amount: one.amount }));
    else onChange(one.mix);
    setText("");
    setAt(0);
  };
  const press = (event: KeyboardEvent) => {
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (found.length === 0) return;
      event.preventDefault();
      setAt((chosen + (event.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      noteTouch(false);
      take(found[chosen]);
    } else if (event.key === "Escape") {
      setText("");
    } else if (event.key === "Backspace" && text === "") {
      noteTouch(false);
      onBackspace();
    }
  };

  return (
    <li className="field" data-alone={alone || undefined}>
      <input
        ref={input}
        value={text}
        onChange={(event) => {
          setText(event.target.value);
          setAt(0);
          setOpen(true);
        }}
        onKeyDown={press}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        placeholder={alone ? "A game, a feeling, a word" : "and …"}
        aria-label={alone ? "A game you love, a feeling, or a word" : "Add a game, a feeling or a word"}
        role="combobox"
        aria-expanded={open && found.length > 0}
        aria-controls={list}
        aria-activedescendant={open && found.length > 0 ? `${list}-${chosen}` : undefined}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={100}
        enterKeyHint="done"
        data-stop=""
      />
      {open && text.trim() !== "" && (
        <ul id={list} role="listbox" className="found" aria-label="What this could be">
          {found.map((one, index) => (
            <li
              key={one.kind === "word" ? one.key : one.kind === "game" ? one.id : "sentence"}
              id={`${list}-${index}`}
              role="option"
              aria-selected={index === chosen}
              aria-disabled={one.kind === "game" && !one.known}
              onPointerDown={(event) => event.preventDefault()}
              onPointerMove={() => setAt(index)}
              onClick={() => {
                noteTouch(true);
                take(one);
                input.current?.focus();
              }}
            >
              <FoundRow one={one} compared={mix.like.length > 0} />
            </li>
          ))}
          {found.length === 0 && <li className="found-none">{data ? "No game and no word for this. Try another." : "Looking …"}</li>}
        </ul>
      )}
    </li>
  );
}

function FoundRow({ one, compared }: { one: Found; compared: boolean }) {
  if (one.kind === "game") {
    return (
      <>
        <span className="found-cover">{one.cover && <img src={coverAddress(one.cover)} alt="" width={36} height={48} />}</span>
        <span className="found-text">
          <small>{one.known ? "like" : "nobody has described its feel yet"}</small>
          <b>
            <Name>{one.name}</Name> {one.year && <i>{one.year}</i>}
          </b>
        </span>
      </>
    );
  }
  return (
    <>
      <span className="found-sign">
        <Icon name={one.kind === "sentence" ? "next" : one.amount === "never" ? "never" : one.amount === "less" ? "minus" : "plus"} />
      </span>
      <span className="found-text">
        <small>{one.kind === "sentence" ? "all of it" : { never: "no", less: compared ? "less" : "little", more: compared ? "more" : "with", lots: "a lot of" }[one.amount]}{one.kind === "word" && one.within && `, ${one.within.toLowerCase()}`}</small>
        <b>{one.text}</b>
      </span>
    </>
  );
}

const AGAINST = /^(no|not|never|without|less|fewer|little)\s+/i;

/** Words are known in the browser, so they are there with the first letter. Games and sentences follow. */
function findAll(typed: string, mix: Mix, data: ReturnType<typeof useFetcher<typeof loader>>["data"]): Found[] {
  const against = AGAINST.exec(typed.trim())?.[1]?.toLowerCase();
  const amount: Amount = !against ? "more" : /less|fewer|little/.test(against) ? "less" : "never";
  const text = typed.trim().replace(AGAINST, "").replace(/^(?:more|a lot of|lots of|with|something|very|an?|the)\s+/i, "").toLowerCase();
  const asked = new Set(mix.wishes.map(({ key }) => key));
  const words = [...WORDS.values()]
    .map((word) => ({ word, quality: quality(text, word.text.toLowerCase(), word.also) }))
    .filter(({ word, quality }) => quality > 0 && !asked.has(word.key))
    .toSorted((a, b) => b.quality - a.quality)
    .slice(0, 5)
    .map(({ word }): Found => ({ kind: "word", key: word.key, text: word.text, within: null, amount }));
  const known = new Set(words.map((word) => (word.kind === "word" ? word.key : "")));
  const others = (data?.aspects ?? [])
    .filter(({ address, label }) => !known.has(address) && !asked.has(address) && label.toLowerCase().includes(text))
    .map(({ address, label, within }): Found => ({ kind: "word", key: address, text: WORDS.get(address)?.text ?? label.toLowerCase(), within: WORDS.has(address) ? null : within, amount }));
  const games = (data?.games ?? []).map(({ id, name, releaseYear, coverImageId, known }): Found => ({ kind: "game", id, name, year: releaseYear, cover: coverImageId, known }));
  const wanted = /^(?:games? )?like /i.test(typed);
  const exact = games.filter((game) => game.kind === "game" && game.known && game.name.toLowerCase().startsWith(text));
  const whole = data?.sentence;
  const all: Found[] = whole
    ? [{
        kind: "sentence",
        text: [...whole.like.map(({ name }) => `like ${name}`), ...whole.more.map(({ address, label }) => WORDS.get(address)?.text ?? label.toLowerCase()), ...whole.less.map(({ address, label }) => `less ${WORDS.get(address)?.text ?? label.toLowerCase()}`), ...whole.never.map(({ address, label }) => `no ${WORDS.get(address)?.text ?? label.toLowerCase()}`)].join(", "),
        mix: [...whole.more.map(({ address }) => ({ key: address, amount: "more" as const })), ...whole.less.map(({ address }) => ({ key: address, amount: "less" as const })), ...whole.never.map(({ address }) => ({ key: address, amount: "never" as const }))].reduce(withWish, whole.like.reduce((sum, { id }) => withGame(sum, id), mix)),
      }]
    : [];
  return [...all, ...(wanted || (exact.length > 0 && words.length < 2) ? [...games, ...words, ...others] : [...words.slice(0, 4), ...games.slice(0, 4), ...others])].slice(0, 7);
}

function quality(text: string, word: string, also: string): number {
  if (text.length === 0) return 0;
  if (word === text || also.split(" ").includes(text)) return 4;
  const bare = word.replace(/^(?:in|on|at|as|with|by|among|under|for|inside|to|a|an|the)\s+(?:an?|the)?\s*/, "");
  if (bare.startsWith(text)) return 3;
  if (` ${word}`.includes(` ${text}`)) return 2.5;
  return ` ${also}`.includes(` ${text}`) ? 2 : 0;
}
