import { labels as t } from "../texts/custom-lists";
import type { StudioState } from "./studio";
import "./formats.css";

// Miniatures use the same three landscape motifs. No example games to load or save.
export const designs = [0, 2, 1, 3];
const colours = ["#ffb180", "#93bbea", "#ed9ec5", "#9fd4c2", "#cfb0fc", "#ffe29a"];

function Cover({ x, y, i, size = 1 }: { x: number; y: number; i: number; size?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
      <rect width="24" height="32" rx="2" fill={colours[i % colours.length]} />
      <circle cx={i % 2 ? 8 : 16} cy={8 + i % 4} r="5" fill="#fff3cd" />
      <path d={["M0 22 8 9l8 13 8-6v15H0Z", "M0 17 9 21 17 10l7 8v13H0Z", "M0 12 12 24 24 9v22H0Z"][i % 3]} fill="#372647" opacity=".52" />
      <path d="M0 27 7 22l9 4 8-5v9q0 2-2 2H2q-2 0-2-2Z" fill="#251931" opacity=".86" />
    </g>
  );
}

function Sample({ design }: { design: number }) {
  if (design === 0) return ["S", "A", "B"].map((letter, row) => (
    <g key={row} transform={`translate(13 ${row * 32 + 3})`}>
      <rect width="114" height="29" rx="4" fill="#ffffff0d" />
      <text x="12" y="20" fontSize="16" fill={colours[2 - row]}>{letter}</text>
      {Array.from({ length: [2, 4, 3][row]! }, (_, i) => <Cover key={i} x={26 + i * 21} y={2} i={row + i} size={0.78} />)}
    </g>
  ));
  if (design === 1) return Array.from({ length: 9 }, (_, i) => <Cover key={i} x={34 + i % 3 * 25} y={Math.floor(i / 3) * 34} i={i} />);
  if (design === 2) return <>
    <text x="32" y="65" fontSize="61" fill="#ffb5ce">1</text>
    <Cover x={58} y={7} size={2.2} i={1} />
    {[3, 2, 1, 0, 4].map((i, j) => <Cover key={i} x={32 + j * 16} y={82} size={0.56} i={i} />)}
  </>;
  return [2, -2, 1, -1, 0].map((i) => (
    <g key={i} transform={`translate(${70 + i * 25} ${51 - 5 * Math.abs(i)}) rotate(${i * 5}) scale(${2.5 - Math.abs(i) * 0.6})`}>
      <Cover x={-12} y={-16} i={i + 2} />
    </g>
  ));
}

export function Formats({ state }: { state: StudioState }) {
  return (
    <fieldset className="formats" aria-label={t.design}>
      {designs.map((design) => (
        <button key={design} aria-pressed={state.variant === design} onClick={() => {
          state.choose(design);
          state.input.current?.focus();
        }}>
          <svg aria-hidden="true" viewBox="0 0 140 100"><Sample design={design} /></svg>
          {t.names[design]}
        </button>
      ))}
    </fieldset>
  );
}
