import "./shops.css";
import { useLocation } from "react-router";
import { fromOf } from "../back/from.ts";
import { useComputer } from "../computer/store.ts";
import type { destinations } from "../shops.server.ts";
import * as say from "../texts/game.ts";
import { where } from "../texts/shops.ts";

type Places = ReturnType<typeof destinations>;

export function Shops({ shops, message }: Pick<Places, "shops" | "message">) {
  const { state } = useLocation();
  const chosen = new URLSearchParams(fromOf(state)?.path.split("?")[1]).getAll("platform");
  const computer = useComputer();
  if (!chosen.length && computer) chosen.push("win");
  const matches = (shop: Places["shops"][number]) => Number(shop.platforms.some((slug) => chosen.includes(slug)));
  return <section className="elsewhere" aria-label={where}>
    {message && <span>{message}</span>}
    {shops.toSorted((a, b) => matches(b) - matches(a)).map(({ name, url }) =>
      <a key={url} href={url} rel="noreferrer">{name} <span aria-hidden="true">↗</span></a>)}
  </section>;
}

export function Elsewhere({ links }: { links: Places["elsewhere"] }) {
  if (!links.length) return null;
  return <section>
    <h2>{say.elsewhere}</h2>
    <Links links={links.slice(0, 8)} />
    {links.length > 8 && <details>
      <summary>{say.more(links.length - 8)}</summary>
      <Links links={links.slice(8)} />
    </details>}
  </section>;
}

function Links({ links }: { links: Places["elsewhere"] }) {
  return <ul className="elsewhere">
    {links.map(({ name, url }) => <li key={name}><a href={url}>{name}</a></li>)}
  </ul>;
}
