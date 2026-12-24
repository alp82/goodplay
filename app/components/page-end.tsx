import type { PointerEvent } from "react";
import { Link } from "react-router";
import { withSide } from "../../core/catalog/query.ts";
import { entryOf, sourceIds } from "../../core/sources.ts";
import close from "../two-lights/close.webp?url";
import whole from "../two-lights/whole.webp?url";
import { Mark } from "./icons";
import { useSide } from "./side";

/** The seam between the two lights goes where the pointer is. app.css makes it follow softly, or not at all. */
function lead({ currentTarget, clientX, pointerType }: PointerEvent<HTMLElement>): void {
  if (pointerType === "touch") return;
  const { left, width } = currentTarget.getBoundingClientRect();
  currentTarget.style.setProperty("--seam", `${(((clientX - left) / width) * 100).toFixed(1)}%`);
}

const letGo = ({ currentTarget }: PointerEvent<HTMLElement>) => void currentTarget.style.removeProperty("--seam");

/**
 * How every page ends: a controller of our own, its left half in the critics'
 * light and its right half in the players'. The sources' terms ask for the
 * credits, links that count included.
 */
export function PageEnd({ hasOwner }: { hasOwner: boolean }) {
  return (
    <footer className="site-footer" onPointerMove={lead} onPointerLeave={letGo}>
      <div className="two-lights" aria-hidden="true">
        <img className="close" src={close} alt="" loading="lazy" />
        <img className="whole" src={whole} alt="" loading="lazy" />
      </div>
      <div className="end-words">
        <p className="end-name">
          <Link to={withSide("/", useSide())} className="site-name">
            <Mark />
            GoodPlay
          </Link>
        </p>
        <Link to="/about" className="end-score">
          How the score works
        </Link>
        {hasOwner && <Link to="/privacy">Contact and privacy</Link>}
        <p className="end-credits">
          Data from{" "}
          {sourceIds.map(entryOf).map(({ title, creditedAs = title, url }) => (
            <a key={url} href={url}>
              {creditedAs}
            </a>
          ))}
        </p>
      </div>
    </footer>
  );
}
