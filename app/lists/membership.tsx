import { OnGame } from "./on-game";
import { useId, useLayoutEffect } from "react";
import { Link } from "react-router";
import { useLibrary } from "./library";
import { labels } from "../texts/custom-lists";
import { myLists } from "../texts/frame";
import "./membership.css";

export default function Membership({ id, mark }: { id: number; mark: (on: boolean) => void }) {
  const { books } = useLibrary();
  const more = useId();
  const matches = books.filter((b) => b.items.some((game) => game.id === id));
  const included = matches.length > 0;
  useLayoutEffect(() => mark(included), [mark, included]);
  if (!included) return <OnGame id={id} />;
  const links = matches.map(({ title, key }) => (
    <Link key={key} to="/lists" state={{ list: key }} title={title || labels.new}>
      {title || labels.new}
    </Link>
  ));
  return (
    <>
      <OnGame id={id} />
      <fieldset className="memberships" aria-label={myLists}>
        {links.slice(0, 2)}
        {links.length > 2 && (
          <>
            <button type="button" popoverTarget={more} aria-label={myLists + " +" + (links.length - 2)}>
              +{links.length - 2}
            </button>
            <div id={more} popover="auto">
              {links.slice(2)}
            </div>
          </>
        )}
      </fieldset>
    </>
  );
}
