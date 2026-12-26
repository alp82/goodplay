import { type CSSProperties, useMemo } from "react";
import type { SteamList } from "../../../core/taste/imported.ts";
import type { TasteForm } from "../../../core/taste/verdicts.ts";
import { useAnswer } from "../../taste/ask.ts";
import { ownLists, wantedIn } from "../../taste/own-lists.ts";
import { useIsHere } from "../../taste/store.ts";
import { Cover, coverArt } from "../cover";
import { Icon } from "../icons";

/** So many covers hang there, and on a phone the first few of them. */
export const SHELF = 14;

interface Hung {
  id: number;
  name: string;
  coverImageId: string | null;
  isLoved: boolean;
}

/**
 * The covers beside the way in. Somebody who has said something about games
 * sees their own, because those are what an account is for. Until there are
 * enough of them, empty places show where more would hang.
 */
export function OwnShelf({ form, steam, others }: { form: TasteForm; steam?: SteamList; others: Omit<Hung, "isLoved">[] }) {
  const isHere = useIsHere();
  const said = useMemo(() => {
    const loved = new Set(form.games.flatMap(({ id, verdict }) => (verdict === "loved" ? [id] : [])));
    const names = new Map([...form.games, ...(form.states ?? [])].map(({ id, name = "" }) => [id, name]));
    const { no: _, ...lists } = ownLists(form);
    const all = [...new Set([...Object.values(lists).flat(), ...wantedIn(form), ...(steam?.games ?? []).slice(0, SHELF).flatMap(([id]) => names.has(id) ? [] : [id])])];
    return [...all.filter((id) => loved.has(id)), ...all.filter((id) => !loved.has(id))].slice(0, SHELF).map((id) => ({ id, name: names.get(id) ?? "", isLoved: loved.has(id) }));
  }, [form, steam]);
  const isOwn = isHere && said.length > 0;
  const { data } = useAnswer("cards", isOwn ? form : null, { games: said.map(({ id }) => id).toSorted((a, b) => a - b) });
  const cards = new Map(data?.map((card) => [card.id, card]));
  const hung: (Hung | null)[] = isOwn
    ? said.map((game) => ({ coverImageId: null, ...game, ...cards.get(game.id) })).map((game) => (data && !cards.has(game.id) ? null : game))
    : others.map((game) => ({ ...game, isLoved: false }));
  const places = Array.from({ length: SHELF }, (_, index) => hung[index] ?? null);
  return (
    <div className="own-covers" data-server={!isHere || undefined} aria-hidden="true">
      <ul>
        {places.map((game, index) => (
          // The places stay the same, and only what hangs there changes.
          <li key={game?.id ?? `place-${index}`} style={{ "--turn": index, ...(game && coverArt(game.coverImageId)) } as CSSProperties} data-empty={!game || (isOwn && !data) || undefined}>
            {game && (!isOwn || data) && (
              <>
                <Cover imageId={game.coverImageId} name={game.name} sizes="(max-width: 760px) 96px, 220px" first />
                {game.isLoved && (
                  <span className="own-covers-heart">
                    <Icon name="heart" />
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
