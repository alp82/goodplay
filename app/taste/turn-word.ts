import { lean } from "../../core/taste/verdicts.ts";
import type { OwnList } from "./list.ts";
import { ownList } from "./store.ts";
import * as say from "../texts/taste.tsx";

/** A word that the page has wrong about them no longer counts. Once more, and their games decide again whether it is true. */
export const turnWord = ({ key, text }: { key: string; text: string }, list: OwnList = ownList) => list.step((form, at) => {
  const isOut = form.traits[key] === "either";
  return { form: lean(form, key, isOut ? null : "either", at), says: { says: isOut ? say.countsAgain : say.countsNoLonger, about: text } };
});
