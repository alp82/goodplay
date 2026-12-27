import { useEffect, useRef } from "react";
import { Link } from "react-router";
import type { YearBest } from "../../../core/catalog/charts.ts";
import { usePlayedOf } from "../../taste/played.ts";
import { SmallCover } from "../cover";
import * as say from "../../texts/lists.ts";

interface Props {
  years: YearBest[];
  /** The one year that is chosen. */
  at: number | null;
  /** Any year will do. */
  isAll: boolean;
  /** Its cover would give a story away. */
  isShut: (game: number) => boolean;
  /** Which computer they are for. With another one some years are gone. */
  pc: string | undefined;
  /** The address of a year, and without one of all years. */
  to: (year: number | null) => string;
}

/** A strip through all years, each with its first game. */
export function Years({ years, at, isAll, isShut, pc, to }: Props) {
  const own = useRef<HTMLElement>(null);
  const isFirst = useRef(true);
  const last = useRef({ at, pc });
  const played = usePlayedOf(years.map(({ id }) => id));
  useEffect(() => {
    // Without a year another computer moves nothing.
    if (!isFirst.current && at === null && last.current.at === null) return;
    last.current = { at, pc };
    const strip = own.current;
    const here = strip?.querySelector<HTMLElement>(`[data-year="${at ?? ""}"]`);
    const isCalm = isFirst.current || matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (strip && here) strip.scrollTo({ left: here.offsetLeft - strip.clientWidth / 2 + here.offsetWidth / 2, behavior: isCalm ? "instant" : "smooth" });
    isFirst.current = false;
  }, [at, pc]);
  if (years.length === 0) return null;
  return (
    <nav ref={own} className="years" aria-label={say.years}>
      <Link to={to(null)} data-year="" aria-current={isAll || undefined} preventScrollReset className="years-all" data-stop="">{say.allTime}</Link>
      {years.map(({ year, id, coverImageId }) => (
        <Link key={year} to={to(year)} data-year={year} aria-current={year === at || undefined} data-lit={played.has(id) || undefined} preventScrollReset data-stop="">
          {coverImageId === null || isShut(id) ? <i /> : <SmallCover key={id} imageId={coverImageId} width={66} height={88} loading="lazy" />}
          <span>{year}</span>
        </Link>
      ))}
    </nav>
  );
}
