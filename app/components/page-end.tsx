import { useEffect, useRef } from "react";
import { Link } from "react-router";
import close from "../two-lights/close.webp?url";
import whole from "../two-lights/whole.webp?url";
import { Ours, Sources } from "./end-links";
import { HomeLink } from "./home-link";
import { Mark } from "./icons";
import { LanguageSwitch } from "./languages";
import * as say from "../texts/frame.tsx";

/** So far below the window the end of a page may be when its light is fetched, so that it is there in time. */
const NEAR = "600px";
/** Alone, as useLate says: a `then` right behind the import wouldn't hear of styles that don't come. */
const bringLight = () => import("../two-lights/light.ts");

/**
 * How every page ends: a controller of our own, its left half in the critics'
 * light and its right half in the players'. The sources' terms ask for the
 * credits, links that count included. What answers a hand there comes only when
 * somebody is near, and without it nothing is missing.
 */
export function PageEnd({ hasOwner }: { hasOwner: boolean }) {
  const footer = useRef<HTMLElement>(null);
  useEffect(() => {
    const end = footer.current!;
    const near = new IntersectionObserver(([seen]) => {
      if (!seen?.isIntersecting) return;
      near.disconnect();
      void bringLight().then((module) => module.light(end), () => {});
    }, { rootMargin: NEAR });
    near.observe(end);
    return () => near.disconnect();
  }, []);
  return (
    <footer className="site-footer" ref={footer}>
      <div className="two-lights" aria-hidden="true">
        <img className="close" src={close} alt="" loading="lazy" />
        <img className="whole" src={whole} alt="" loading="lazy" />
      </div>
      <div className="end-words">
        <p className="end-name">
          <HomeLink className="site-name">
            <Mark />
            GoodPlay
          </HomeLink>
          <Ours />
        </p>
        <Link to="/about" className="end-score">
          {say.scoreWorks}
        </Link>
        {hasOwner && <Link to="/privacy">{say.contact}</Link>}
        <LanguageSwitch />
        <p className="end-credits">
          {say.dataFrom} <Sources />
        </p>
      </div>
    </footer>
  );
}
