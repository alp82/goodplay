import type { GameCard } from "../../core/catalog/search.ts";
import { addressOf } from "../components/arriving.ts";
import { Cards } from "./cards.ts";
import { Globe } from "./globe.ts";
import { type Ground, readGround } from "./ground.ts";
import { Labels } from "./labels.ts";
import type { Told } from "./motion.ts";
import { Names } from "./names.ts";
import { Pilot } from "./pilot.ts";
import type { Hanging } from "./spot.ts";

/** Everything that draws and flies. It comes after the page, so that no page waits for it. */
export interface Planet {
  pilot: Pilot;
  cards: Cards;
  ground: Ground;
}

export interface Listener extends Pick<Told, "onSteer" | "isCovered" | "onSpread"> {
  onShow: (card: GameCard | null) => void;
  onOpen: (card: GameCard, hanging: Hanging) => void;
}

export async function startPlanet({ file, sky }: { file: string; sky: HTMLElement }, { onShow, onOpen, ...page }: Listener): Promise<Planet> {
  const ground = await readGround(file);
  const canvas = newCanvas();
  const globe = new Globe(canvas, ground);
  const cards = new Cards(ground);
  let shown = -1;
  const pilot: Pilot = new Pilot(globe, { labels: new Labels(sky, ground.head.regions), names: new Names(sky) }, {
    ...page,
    onShow: (index) => {
      shown = index;
      onShow(index < 0 ? null : cards.get(index));
    },
    onOpen: (index) => void cards.bring(index).then((card) => card && onOpen(card, hangingOf(globe, index, card))),
  });
  globe.imageOf = (index) => {
    const image = cards.get(index)?.coverImageId;
    return image ? addressOf(image, "cover_big") : null;
  };
  cards.onCome = () => {
    if (shown >= 0) onShow(cards.get(shown));
    pilot.wake();
  };
  return { pilot, cards, ground };
}

/** A new one each time, because what one has drawn on is given back when somebody leaves. */
function newCanvas(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "application");
  canvas.setAttribute("aria-label", "Planet of all games");
  canvas.setAttribute("aria-keyshortcuts", "ArrowUp ArrowDown ArrowLeft ArrowRight + - Enter Escape");
  return canvas;
}

function hangingOf(globe: Globe, index: number, card: GameCard): Hanging {
  const { x, y } = globe.spotOf(index);
  const tall = globe.tallOf(index);
  return { image: card.coverImageId ? addressOf(card.coverImageId, "cover_big") : "", left: x - tall * 0.375, top: y - tall / 2, width: tall * 0.75 };
}
