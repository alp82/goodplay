import { createContext, use, type ReactNode } from "react";

/** Only used during document rendering. A crawler never needs the client router. */
export const SharedTags = /* @__PURE__ */ createContext<ReactNode>(null);

export function PictureTags() {
  return use(SharedTags);
}
