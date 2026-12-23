import { lazy, Suspense, useEffect, useState } from "react";

/** What the buttons do comes with the first controller, because few people have one here. */
const Controller = lazy(() => import("./controller"));

/** Nothing until a game controller is connected. */
export function WaitForController() {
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
          <Controller />
        </Suspense>
      )}
    </output>
  );
}
