import { useSyncExternalStore } from "react";
import { withSide } from "../../../core/catalog/query.ts";
import { chartsPath } from "../../charts/ways.ts";
import type { Route } from "../../routes/+types/feel";
import { isAllOf, seeAll, seenNow } from "../../word-planet/seen.ts";
import { AllGroups, Group, WordList } from "./all-words";
import { Answer } from "./answer";
import type { useChanges } from "./use-changes.ts";

interface Props {
  data: Route.ComponentProps["loaderData"];
  changes: ReturnType<typeof useChanges>;
  platforms: { slug: string; name: string }[];
  guesses: boolean;
  taste: { suits: boolean; isStranger: boolean; own: "comes" | "failed" | null };
}

const neverChanges = () => () => {};

/** The planet of words as a list, for whoever has no planet: the games of a word or a sentence, and all words. */
export default function FeelList({ data, changes, platforms, guesses, taste }: Props) {
  const { side } = data.query;
  // Without scripts nobody could bring all the words.
  const isHere = useSyncExternalStore(neverChanges, () => true, () => false);
  if (data.group) return <><Group group={data.group} side={side} /><AllGroups side={side} /></>;
  return (
    <>
      <Answer
        answers={data.answers} answer={data} first={data.first} guesses={guesses && data.shows === "start"} changes={changes} platforms={platforms} taste={taste} open={data.at}
        onLift={() => seeAll(!isAllOf(seenNow()))} more={data.pageCount > 1 ? withSide(chartsPath(data.query), side) : null}
      />
      {isHere && data.shows === "start" ? <WordList side={side} /> : <AllGroups side={side} />}
    </>
  );
}
