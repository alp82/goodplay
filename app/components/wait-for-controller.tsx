import { useEffect, useState } from "react";
import { useLate } from "./late.ts";

/** What the buttons do comes with the first controller, because few people have one here. */
const bringController = () => import("./controller");

/** Nothing until a game controller is connected. */
export function WaitForController() {
  const [connected, setConnected] = useState(false);
  const { Part: Controller, bring } = useLate(bringController);

  useEffect(() => {
    const count = () => {
      const isThere = navigator.getGamepads?.().some((pad) => pad?.mapping === "standard") ?? false;
      setConnected(isThere);
      if (isThere) bring();
    };
    count();
    addEventListener("gamepadconnected", count);
    addEventListener("gamepaddisconnected", count);
    return () => {
      removeEventListener("gamepadconnected", count);
      removeEventListener("gamepaddisconnected", count);
    };
  }, [bring]);

  return (
    <output className="controller-note">
      {connected && Controller && <Controller />}
    </output>
  );
}
