import { Link } from "react-router";
import { Icon } from "./icons";
import * as say from "../texts/lists.ts";

interface PagesProps {
  page: number;
  count: number;
  /** There are more pages than `count`, but nobody counted them. */
  more?: boolean;
  /** The address of a page. */
  to: (page: number) => string;
}

export function Pages({ page, count, more = false, to }: PagesProps) {
  if (count < 2) return null;
  return (
    <nav aria-label={say.pages} className="pages">
      {page > 1 && (
        <Link to={to(Math.min(page - 1, count))} rel="prev" className="button quiet" data-stop="">
          <Icon name="previous" />
          {say.previousPage}
        </Link>
      )}
      <span>
        {say.pageOf(page, more ? null : count)}
      </span>
      {page < count && (
        <Link to={to(page + 1)} rel="next" className="button" data-stop="">
          {say.nextPage}
          <Icon name="next" />
        </Link>
      )}
    </nav>
  );
}
