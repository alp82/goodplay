import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router";

/** Says the title of a page that came without a reload. A screen reader would notice nothing otherwise. */
export function Arrival() {
  const { key } = useLocation();
  const last = useRef(key);
  const [arrived, setArrived] = useState<{ key: string; title: string } | null>(null);
  useEffect(() => {
    if (last.current === key) return;
    last.current = key;
    setArrived({ key, title: document.title });
  }, [key]);
  return (
    // A new element is read out also when the title stays the same, as after sorting.
    <output className="visually-hidden arrival">{arrived && <span key={arrived.key}>{arrived.title}</span>}</output>
  );
}
