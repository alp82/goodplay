import type { ReactNode } from "react";
import { Form } from "react-router";
import type { FilterOption } from "../../../core/catalog/overview.ts";
import type { Side } from "../../../core/catalog/query.ts";
import { type Among, type Mix, readAmong } from "../../feel/query.ts";
import { AgePill, PlatformPill, PlayPill, useChoices, YearsPanel } from "../filters";
import * as say from "../../texts/feel.ts";
import { showGames } from "../../texts/lists.ts";

interface AmongFiltersProps {
  mix: Mix;
  side: Side;
  platforms: FilterOption[];
  /** There with whom one plays only stands once it was said. */
  isStart?: boolean;
  onChange: (among: Among) => void;
  /** The page that it stands on. */
  action?: string;
  children?: ReactNode;
}

/** What somebody can play at all: with whom, how old, on which platform, and from which years. */
export function AmongFilters({ mix, side, platforms, isStart = false, onChange, action = "/feel", children }: AmongFiltersProps) {
  const { pill, onSubmit } = useChoices((params) => onChange(readAmong(params)));
  const { play, age, platform, from, to } = mix.among;
  return (
    <search className="filters among" aria-label={say.whichGames}>
      <Form action={action} onSubmit={onSubmit}>
        {/* The sentence goes along where no script runs. */}
        {mix.like.map((id) => (
          <input key={id} type="hidden" name="like" value={id} />
        ))}
        {mix.wishes.map(({ key, amount }) => (
          <input key={key} type="hidden" name={amount} value={key} />
        ))}
        {mix.me && <input type="hidden" name="me" value="1" />}
        {mix.among.upcoming && <input type="hidden" name="upcoming" value="1" />}
        {side !== "both" && <input type="hidden" name="side" value={side} />}
        {(!isStart || play !== null) && <PlayPill chosen={play} {...pill} />}
        <AgePill chosen={age} {...pill} />
        {children ?? <PlatformPill platforms={platforms} chosen={platform} {...pill} />}
        <YearsPanel from={from} to={to} />
        <noscript>
          <button type="submit" className="pill">
            {showGames}
          </button>
        </noscript>
      </Form>
    </search>
  );
}
