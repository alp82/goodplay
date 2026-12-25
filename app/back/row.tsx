import { type CSSProperties, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { isRealWidth } from "../../core/pictures/address.ts";
import { addressOf } from "../components/arriving.ts";
import { bring } from "../planet/bring.ts";
import { type Beside, type From, isWhole } from "./from.ts";
import { breathOf, darkOf, type Head, lightOf } from "./veil.ts";

/** Up to this width the words stand below the cover. */
const PHONE = 760;
/** Beside the cover nothing else is seen while nobody does anything, in widths of it. */
const NEXT = 1.7;

/**
 * The covers that hang beside this one where somebody found it. They lie in the page's picture behind the words: hardly
 * to be seen, and lit under a hand or for the keyboard. `isMeant`: the keyboard has come there without a mouse.
 */
export default function Row({ game, from, hasPlace, isMeant }: { game: number; from: From | null; hasPlace: boolean; isMeant: boolean }) {
  const row = useRef<HTMLSpanElement>(null);
  const beside = useBeside(game, from, hasPlace);
  const head = useHead(row);
  // A finger is never above anything, so nothing would light up.
  const [hasHand] = useState(() => matchMedia("(hover: hover)").matches);
  const isThere = head !== null && beside.length > 0;
  return (
    <span ref={row} className="row" aria-hidden="true" style={head ? ({ "--at": `${head.cover.left}px`, "--cover": `${head.cover.width}px`, width: `${head.wide}px`, height: `${head.cover.height}px` } as CSSProperties) : undefined}>
      {isThere && (
        <span className="row-breath" style={{ maskImage: breathOf(head) }}>
          {beside.filter(({ x }) => Math.abs(x) < NEXT).map((one) => <Neighbour key={`${one.x} ${one.y}`} {...one} />)}
        </span>
      )}
      {isThere && (hasHand || isMeant) && (
        <span className="row-lit">
          {(["dark", "bright"] as const).map((layer) => (
            <span key={layer} className={`row-${layer}`} style={{ maskImage: layer === "dark" ? darkOf(head) : lightOf(head) }}>
              {beside.map((one) => <Neighbour key={`${one.x} ${one.y}`} {...one} />)}
            </span>
          ))}
        </span>
      )}
    </span>
  );
}

/** One whose picture doesn't come isn't there. */
function Neighbour({ image, x, y, w, turn }: Beside) {
  const [isThere, setThere] = useState(false);
  const look = (one: HTMLImageElement | null) => {
    if (one?.complete) setThere(isRealWidth(one.naturalWidth));
  };
  const style = { "--x": x, "--y": y, "--w": w, "--away": Math.min(6, Math.abs(x)).toFixed(2), rotate: turn ? `${turn}rad` : undefined } as CSSProperties;
  return <img ref={look} src={addressOf(image, "cover_big")} alt="" decoding="async" data-there={isThere || undefined} style={style} onLoad={({ currentTarget }) => look(currentTarget)} onError={() => setThere(false)} />;
}

/** So few are known of a planet that hasn't told the names of all covers yet. */
const FEW = 6;
/** What hung there when somebody opened the game, or on the planet of all games what hangs there anyway. */
function useBeside(game: number, from: From | null, hasPlace: boolean): Beside[] {
  const [found, setFound] = useState<Beside[]>([]);
  const known = from?.beside ?? [];
  const isAsked = hasPlace && (from === null || (isWhole(from) && known.length < FEW));
  useEffect(() => {
    if (!isAsked) return;
    const gone = new AbortController();
    // Without its neighbours the arrow still shows the way.
    bring(`/planet/beside/${game}`, { signal: gone.signal }).then((answer) => answer.json()).then((next: Beside[]) => gone.signal.aborted || setFound(next), () => {});
    return () => gone.abort();
  }, [game, isAsked]);
  return found.length > 0 ? found : known;
}

/** Where cover and words stand. It is measured again whenever something in the head changes its size. */
function useHead(row: React.RefObject<HTMLElement | null>): Head | null {
  const [head, setHead] = useState<Head | null>(null);
  useLayoutEffect(() => {
    const around = row.current?.closest<HTMLElement>(".game-head");
    const [cover, words, title] = [".game-cover", ".game-words", "h1"].map((one) => around?.querySelector<HTMLElement>(one));
    if (!around || !cover || !words || !title) return;
    const measure = () => {
      const { left, top, width, height } = cover.getBoundingClientRect();
      // A page that sleeps has no sizes.
      if (width === 0) return;
      const next: Head = {
        wide: document.documentElement.clientWidth, isPhone: innerWidth <= PHONE, cover: { left, width, height },
        words: { left: words.getBoundingClientRect().left, name: title.getBoundingClientRect().top - top, reach: reachOf(words, top + height) },
      };
      setHead((before) => (JSON.stringify(before) === JSON.stringify(next) ? before : next));
    };
    const watch = new ResizeObserver(() => flushSync(measure));
    for (const one of [around, cover, words]) watch.observe(one);
    measure();
    return () => watch.disconnect();
  }, [row]);
  return head;
}

/** How far to the right something is written beside the cover. */
function reachOf(words: HTMLElement, bottom: number): number {
  const range = document.createRange();
  let far = 0;
  for (const one of words.querySelectorAll("h1, p, li, dt, dd, a, span")) {
    range.selectNodeContents(one);
    const { top, right, width } = range.getBoundingClientRect();
    if (width > 0 && top < bottom) far = Math.max(far, right);
  }
  return far;
}
