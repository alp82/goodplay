import { useTaste } from "../../taste/store.ts";
import { SAYS } from "../../taste/words.ts";
import * as say from "../../texts/taste.tsx";

/** With no catalog only the browser's own names are known. No links by old game number. */
export default function SavedHere() {
  const { form, verdicts, states } = useTaste();
  const games = new Map<number, string>();
  for (const { id, name } of [...form.games, ...(form.states ?? [])]) if (name) games.set(id, name);
  if (!games.size) return null;
  return (
    <section className="said-list">
      <h2>{say.yourGames}</h2>
      <ul>
        {[...games].map(([id, name]) => {
          const words = new Set([verdicts.get(id), states.get(id)]);
          return <li key={id}><bdi>{name}</bdi> · {[...words].flatMap((word) => word ? [SAYS[word].text] : []).join(", ")}</li>;
        })}
      </ul>
    </section>
  );
}
