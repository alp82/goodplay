import { entryOf, sourceIds } from "../../core/sources.ts";
import goodwatch from "../two-lights/goodwatch.svg?no-inline";
import x from "../two-lights/x.svg?no-inline";
import * as say from "../texts/frame.tsx";

/** The credits, which every page owes. The footer has them, and so has the row below a planet. */
export const Sources = () => sourceIds.map(entryOf).map(({ title, creditedAs = title, url }) => <a key={url} href={url}>{creditedAs}</a>);

/** Who made this, and the other site that is good. Each sign is a picture with its disc, so that neither the scripts nor the styles of a page carry it. Both open a new tab, so that the page stays. */
export const Ours = () => (
  <span className="ours">
    <a href="https://x.com/alperortac" target="_blank" rel="me noopener">
      <span><small>{say.madeBy}</small> alperortac</span>
      <img src={x} alt={say.onX} loading="lazy" />
    </a>
    <a href="https://goodwatch.app/" target="_blank" rel="noopener">
      <span><small>{say.forFilms}</small> GoodWatch</span>
      <img src={goodwatch} alt="" loading="lazy" />
    </a>
  </span>
);
