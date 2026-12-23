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
  down: "m6 9.5 6 6 6-6",
  out: "M8 16 16.5 7.5M9 7.5h7.5V15",
  close: "M6 6l12 12M18 6 6 18",
  next: "m9.5 6 6 6-6 6",
  previous: "m14.5 6-6 6 6 6",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  never: "M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M6.6 6.6l10.8 10.8",
  wild: "M12 3.5l2.2 6.3 6.3 2.2-6.3 2.2L12 20.5l-2.2-6.3L3.5 12l6.3-2.2z",
  again: "M19 12a7 7 0 1 1-2.2-5.1M19 4v4.5h-4.5",
  heart: "M12 19.6 4.9 12.4a4.6 4.6 0 0 1 6.5-6.5l.6.6.6-.6a4.6 4.6 0 0 1 6.5 6.5z",
  check: "m5 12.6 4.6 4.6L19 7.4",
  bookmark: "M7 4.5h10a.5.5 0 0 1 .5.5v14.6L12 15.8l-5.500 3.800V5a.5.5 0 0 1 .5-.5z",
  undo: "M8.500 5 4.500 9l4 4M5 9h8.500a5 5 0 0 1 0 10H9",
  play: "M8 5.500v13L18.500 12z",
  mail: "M4.500 6h15a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1zM4 7l8 6 8-6",
  eye: "M2.500 12S6 5.750 12 5.750 21.500 12 21.500 12 18 18.250 12 18.250 2.500 12 2.500 12zM12 9.250a2.750 2.750 0 1 0 0 5.500 2.750 2.750 0 0 0 0-5.500",
  eyeOff: "M4 4l16 16M9.900 6a9 9 0 0 1 2.100-.250c6 0 9.500 6.250 9.500 6.250a17 17 0 0 1-2.900 3.500M6.200 7.900A16 16 0 0 0 2.500 12S6 18.250 12 18.250a9.300 9.300 0 0 0 3.800-.800M10 10a2.750 2.750 0 0 0 3.900 3.900",
  key: "M8 11.500a4 4 0 1 0 0 8 4 4 0 0 0 0-8M11 12.800 19.500 4.300M16 7.800l3 3M13.500 10.300l2 2",
  person: "M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8M4.500 20c.7-3.700 3.600-5.500 7.500-5.500s6.800 1.800 7.500 5.500",
  cards: "M5.500 7.500 13.500 5a1 1 0 0 1 1.200.7l3 9.800a1 1 0 0 1-.7 1.200L9 19.200a1 1 0 0 1-1.200-.7l-3-9.800a1 1 0 0 1 .7-1.200M17.500 6.500l1.700.3a1 1 0 0 1 .8 1.200l-1.500 8",
} as const;

export function Icon({ name }: { name: keyof typeof PATHS }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
