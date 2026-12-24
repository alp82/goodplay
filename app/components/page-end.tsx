import { Link } from "react-router";
import { entryOf, sourceIds } from "../../core/sources.ts";

/**
 * How every page ends: the two halves of the score come together, and where
 * the number would stand is the way to how it works. The sources' terms ask
 * for the rest, links that count included.
 */
export function PageEnd({ hasOwner }: { hasOwner: boolean }) {
  return (
    <footer className="site-footer">
      <svg className="end-ring" viewBox="0 0 100 100" fill="none" strokeWidth={3} strokeLinecap="round" aria-hidden="true">
        <path className="critics" d="M50 92A42 42 0 0 1 48.2 8" />
        <path className="players" d="M50 92A42 42 0 0 0 51.8 8" />
      </svg>
      <p className="end-score">
        <Link to="/about">How the score works</Link>
      </p>
      <small className="end-credits">
        <span>
          Data from{" "}
          {sourceIds.map(entryOf).map(({ title, creditedAs = title, url }) => (
            <a key={url} href={url}>
              {creditedAs}
            </a>
          ))}
        </span>
        <span>Not affiliated with or endorsed by any of them</span>
        {hasOwner && <Link to="/privacy">Contact and privacy</Link>}
      </small>
    </footer>
  );
}
