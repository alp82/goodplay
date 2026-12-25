import { useEffect, useRef } from "react";
import { Corners } from "./corners";
import type { Sayable } from "./held.ts";
import { lies, useSeen } from "./stage.ts";

/** The corners of the covers that a planet shows right now, above its picture. */
export function CornersRoom() {
  return (
    <div className="corners-room">
      {useSeen().map(({ key, game }) => <OnCover key={key} own={key} game={game} />)}
    </div>
  );
}

function OnCover({ own, game }: { own: string; game: Sayable }) {
  const element = useRef<HTMLDivElement>(null);
  useEffect(() => lies(own, element.current!), [own]);
  return <div ref={element} className="corners-spot"><Corners game={game} /></div>;
}
