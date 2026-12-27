import Estimate from "./estimate";
import { usePanel } from "./opens";
import type { Choice } from "./parts.ts";
import "./on-game.css";
import { onYours } from "../texts/computer.ts";

export default function OnGame({ game, pc }: { game: number; pc: Choice }) {
  const [open, panel] = usePanel();
  return <>
    <Estimate game={game} pc={pc}>{(text) => (
      <button type="button" className="pc-game" aria-haspopup="dialog" onClick={open}><span>{onYours}<strong>{text}</strong></span></button>
    )}</Estimate>
    {panel}
  </>;
}
