/** The mark: the score's two halves around a play sign. The halves turn while a page loads. */
export function Mark() {
  return (
    <svg className="mark" viewBox="0 0 100 100" aria-hidden="true">
      <g className="mark-halves">
        <path className="critics" d="M44 91.6A42 42 0 0 1 44 8.4" />
        <path className="players" d="M56 91.6A42 42 0 0 0 56 8.4" />
      </g>
      <path className="mark-play" d="M41 33.5v33L69 50z" />
    </svg>
  );
}

const PATHS = {
  search: "M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13M15.3 15.3 20 20",
  filter: "M4.5 7h15M7.5 12h9M10.5 17h3",
  down: "m6 9.5 6 6 6-6",
  out: "M8 16 16.5 7.5M9 7.5h7.5V15",
  close: "M6 6l12 12M18 6 6 18",
  next: "m9.5 6 6 6-6 6",
  previous: "m14.5 6-6 6 6 6",
  back: "M20 12H4.5M11 5.5 4.5 12l6.5 6.5",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  never: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M6.6 6.6l10.8 10.8",
  wild: "M12 3.5l2.2 6.3 6.3 2.2-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2z",
  again: "M19 12a7 7 0 1 1-2.2-5.1M19 4v4.5h-4.5",
  heart: "M12 19.6 4.9 12.4a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z",
  check: "m5 12.6 4.6 4.6L19 7.4",
  bookmark: "M7 4.5h10a.5.5 0 0 1 .5.5v14.6L12 15.8l-5.5 3.8V5a.5.5 0 0 1 .5-.5z",
  undo: "M8.5 5 4.5 9l4 4M5 9h8.5a5 5 0 0 1 0 10H9",
  play: "M8.5 5.6v12.8a.6.6 0 0 0 .92.5l10-6.4a.6.6 0 0 0 0-1l-10-6.4a.6.6 0 0 0-.92.5z",
  flag: "M6.5 20.5V4M6.5 4.8h11.3l-2.7 4 2.7 4H6.5",
  pause: "M7 5.5h3v13H7zM14 5.5h3v13h-3z",
  controller: "M7.8 6.5h8.4a4.8 4.8 0 0 1 4.7 4l.9 5.2a2.6 2.6 0 0 1-4.6 2.1L15.3 15.5H8.7l-1.9 2.3a2.6 2.6 0 0 1-4.6-2.1l.9-5.2a4.8 4.8 0 0 1 4.7-4M8.2 9.2v3.2M6.6 10.8h3.2M15.9 10.8h.01",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.5 20c.7-3.7 3.6-5.5 7.5-5.5s6.8 1.8 7.5 5.5",
  cards: "M5.5 7.5 13.5 5a1 1 0 0 1 1.2.7l3 9.8a1 1 0 0 1-.7 1.2L9 19.2a1 1 0 0 1-1.2-.7l-3-9.8a1 1 0 0 1 .7-1.2M17.5 6.5l1.7.3a1 1 0 0 1 .8 1.2l-1.5 8",
  together: "M8 5.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M2.5 19c.3-3.3 2.3-5 5.5-5 1.7 0 3 .5 4 1.5 1-1 2.3-1.5 4-1.5 3.2 0 5.2 1.7 5.5 5M16 5.5A2.75 2.75 0 1 0 16 11a2.75 2.75 0 0 0 0-5.5",
  against: "M4.5 4.5 16 16M19.5 4.5 8 16M13.5 18.5l5-5M5.5 13.5l5 5M16.5 16.5l3 3M7.5 16.5l-3 3",
  others: "M7 5.5A2.75 2.75 0 1 0 7 11a2.75 2.75 0 0 0 0-5.5M2 19c.3-3.3 2-5 5-5s4.7 1.7 5 5M18 8.5v7M14.5 12h7",
  crowd: "M12 7.5a2.75 2.75 0 1 0 0 5.5 2.75 2.75 0 0 0 0-5.5M6.5 20c.3-2.9 2.2-4.5 5.5-4.5s5.2 1.6 5.5 4.5M5.5 4.5a2 2 0 1 0 0 4 2 2 0 0 0 0-4M2 15c.2-2.2 1.4-3.5 3.7-3.5M18.5 4.5a2 2 0 1 1 0 4 2 2 0 0 1 0-4M22 15c-.2-2.2-1.4-3.5-3.7-3.5",
  language: "M5.5 5h13a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H12l-4.5 3.5V16h-2A1.5 1.5 0 0 1 4 14.5v-8A1.5 1.5 0 0 1 5.5 5zM8 9h8M8 12h5",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return <PathIcon path={PATHS[name]} />;
}

export function PathIcon({ path }: { path: string }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={path} />
    </svg>
  );
}
