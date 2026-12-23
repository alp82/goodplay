import { Link } from "react-router";
import { Icon } from "./icons";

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
    <nav aria-label="Pages" className="pages">
      {page > 1 && (
        <Link to={to(Math.min(page - 1, count))} rel="prev" className="button quiet" data-stop="">
          <Icon name="previous" />
          Previous page
        </Link>
      )}
      <span>
        Page {page.toLocaleString("en")}
        {!more && ` of ${count.toLocaleString("en")}`}
      </span>
      {page < count && (
        <Link to={to(page + 1)} rel="next" className="button" data-stop="">
          Next page
          <Icon name="next" />
        </Link>
      )}
    </nav>
  );
}
