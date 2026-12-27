import { Fragment, type ReactNode } from "react";
import type { ForReader, Offered } from "../../core/catalog/reader.ts";
import type { WayToPlay } from "../../core/catalog/ways.ts";
import { Icon } from "./icons";
import * as say from "../texts/game.ts";

/** With whom, in which language, and from what age. A sign for each, and nothing for what nobody knows. */
export function HowToPlay({ ways, offered, forReader: { language, rating } }: { ways: WayToPlay[]; offered: Offered; forReader: ForReader }) {
  if (ways.length === 0 && !language && !rating) return null;
  return (
    <section aria-labelledby="playing-heading" className="playing">
      <h3 id="playing-heading" className="visually-hidden">
        {say.howToPlay}
      </h3>
      <ul className="signs">
        {[...Map.groupBy(ways, ({ way }) => way)].map(([way, places]) => (
          <Sign key={way} icon={<Icon name={way === "alone" ? "person" : way} />} name={say.ways[way]} more={whereTexts(places)} />
        ))}
        {language && <Spoken language={language} offered={offered.languages} />}
        {rating && (
          <Sign icon={<b className="rating">{rating.sign.replace(/ |\+$/g, "")}</b>} name={say.age(rating.from)} more={[rating.board === "CLASS_IND" ? "ClassInd" : rating.board]} />
        )}
      </ul>
    </section>
  );
}

function Sign({ icon, name, more }: { icon: ReactNode; name: string; more: ReactNode[] }) {
  return (
    <li>
      {icon}
      <strong>{name}</strong>{" "}
      {more.length > 0 && (
        <p>
          {more.map((line, index) => (
            <Fragment key={index}>
              {index > 0 && <br />}
              {line}
            </Fragment>
          ))}
        </p>
      )}
    </li>
  );
}

/** "2 on one screen" and "up to 4 online", or "2 on one screen or online" where it is the same number. */
function whereTexts(ways: WayToPlay[]): string[] {
  return [...Map.groupBy(ways, ({ players }) => players)].flatMap(([players, same]) => {
    const places = same.flatMap(({ place }) => say.places[place] || []).join(say.or);
    if (players === null) return places || [];
    return say.upTo(players, places);
  });
}

function Spoken({ language, offered }: { language: NonNullable<ForReader["language"]>; offered: Offered["languages"] }) {
  const isMissing = "missing" in language;
  const others = offered.length - (isMissing ? 0 : 1);
  const more = others > 0 && (
    <a href="#languages">
      {say.otherLanguages(others)}
    </a>
  );
  return (
    <Sign
      icon={<Icon name="language" />}
      name={isMissing ? say.notKnown(language.missing) : say.inLanguage(language.name)}
      more={[...(isMissing ? [] : heardTexts(language, offered)), more].filter(Boolean)}
    />
  );
}

/** Voices in other languages are worth a word only to those who won't hear their own. */
function heardTexts({ voices, texts }: { voices: boolean; texts: boolean }, offered: Offered["languages"]): string[] {
  if (voices) return [texts ? say.voicesAndTexts : say.voices];
  const heard = offered.filter((other) => other.voices).map(({ name }) => name);
  const best = heard.find((name) => name === say.english) ?? heard[0];
  return best === undefined ? [say.texts] : [say.texts, say.voicesIn(best)];
}
