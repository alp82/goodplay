import { useEffect, useState } from "react";
import type { Scene as Picture } from "../../../core/igdb/scene.ts";
import { Scene } from "../scene";

/** The next picture has come in by then, in milliseconds. */
const COMES_IN = 900;

/** A wide picture of the first game, behind the top of the page. It stays until the next one is there. */
export function Behind({ scene }: { scene: Picture | null }) {
  const [all, setAll] = useState<Picture[]>(scene ? [scene] : []);
  const last = all.at(-1);
  if (scene && last?.imageId !== scene.imageId) setAll([...all.slice(-1), scene]);
  if (!scene && last) setAll([]);
  useEffect(() => {
    if (all.length < 2) return;
    const timer = setTimeout(() => setAll((now) => now.slice(-1)), COMES_IN);
    return () => clearTimeout(timer);
  }, [all]);
  return all.map((one, at) => (
    <div key={one.imageId} className="behind" data-leaves={at < all.length - 1 || undefined}>
      <Scene picture={one} />
    </div>
  ));
}
