import { lazy, Suspense, useEffect, useState } from "react";

/** What its buttons do comes with the first controller, because few people have one here. */
const Buttons = lazy(() => import("./controller-buttons"));

/** Nothing until a game controller is connected. */
export function Controller() {
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    const count = () => setConnected(navigator.getGamepads?.().some((pad) => pad?.mapping === "standard") ?? false);
    count();
    addEventListener("gamepadconnected", count);
    addEventListener("gamepaddisconnected", count);
    return () => {
      removeEventListener("gamepadconnected", count);
      removeEventListener("gamepaddisconnected", count);
    };
  }, []);

  return (
    <output className="controller-note">
      {connected && (
        <Suspense>
          <Buttons />
        </Suspense>
      )}
    </output>
  );
}
