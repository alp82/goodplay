import { useId } from "react";

function Laptop({ glass }: { glass: string }) {
  return <>
    <path d="M22 70 13 16Q12 11 18 11H110Q115 11 116 16L124 70Z" fill="#53495e" stroke="#ada3b8" strokeWidth="2"/>
    <path d="M30 63 23 19H108L115 63Z" fill={glass} stroke="#201928" strokeWidth="3"/>
    <path d="M28 52 49 36 70 51 84 41 114 58 115 63H30Z" fill="#463954"/>
    <path d="m44 57 21-14 14 9 10-3 26 10v4H30Z" fill="#241f30"/>
    <path d="m14 11 9 1-1 6-7-1M118 52l5 8-7 1-1-8" fill="#d4c8db"/>
    <path d="M22 70H124L149 84V90H11Q7 90 8 84Z" fill="#766881" stroke="#d4c9e3" strokeWidth="2"/>
    <path d="M9 85H148V90H11Z" fill="#342b3d"/>
    <path d="M31 72H116L127 78H23Z" fill="#241b31"/>
    <path d="m59 83 2-3h26l4 3" fill="#cabed6"/>
  </>;
}

function Desktop({ glass }: { glass: string }) {
  return <>
    <path d="M71 66H89L92 84H108V88H52V84H68Z" fill="#c6bed7"/>
    <rect x="17" y="6" width="126" height="65" rx="6" fill="#dfd5ec"/>
    <rect x="20" y="9" width="120" height="53" rx="3" fill={glass}/>
    <path d="M20 50Q47 15 83 41T140 19V62H20" fill="#f3eaff" opacity=".58"/>
    <path d="M20 57Q45 33 72 48T140 36V62H20" fill="#74638e"/>
    <path d="M79 66h3" stroke="#695a78" strokeWidth="2"/>
    <path d="M38 90H120L127 95H31Z" fill="#eee7f6"/>
  </>;
}

function Tower({ glass }: { glass: string }) {
  return <g strokeLinejoin="round">
    <path d="M34 14 94 4 126 11 66 23Z" fill="#9888b1"/>
    <path d="M34 14 66 23V92L34 82Z" fill="#453954" stroke="#baacce" strokeWidth="2"/>
    <path d="M66 23 126 11V80L66 92Z" fill="#292237" stroke="#b6a4cc" strokeWidth="2"/>
    <path d="M71 27 121 17V64L71 74Z" fill={glass} opacity=".56"/>
    <path d="M41 25 58 30M41 31 58 36M41 37 58 42M41 43 58 48M41 49 58 54M41 55 58 60M41 61 58 66M41 67 58 72" stroke="#21182c" strokeWidth="3"/>
    <path d="m47 78 7 2" stroke="#faf4ff" strokeWidth="3"/>
    <path d="M96 30 113 27V44L96 47Z" fill="#332642" stroke="#dfcdfb" strokeWidth="2"/>
    <path d="M80 34V51M86 33V50" stroke="#eee3ff" strokeWidth="3"/>
    <path d="M76 56 121 47V59L76 68Z" fill="#21192c" stroke="#f3e8ff" strokeWidth="2"/>
    <path d="m83 61 20-4" stroke="#cec0ff" strokeWidth="3"/>
  </g>;
}

function Showcase({ glass }: { glass: string }) {
  return <g strokeLinejoin="round">
    <path d="M14 21 41 5H140L148 15V82L137 91H37L14 76Z" fill="#191323" stroke="#d9c6ff" strokeWidth="2.5"/>
    <path d="M14 21 41 5H140L126 20Z" fill="#7e6a98"/>
    <path d="M24 18 42 9H125L116 16Z" fill="#332744"/>
    <path d="M36 21H128V77H36Z" fill={glass} opacity=".42"/>
    <path d="M17 25 32 31V77L17 69Z" fill="#56436d"/>
    <path d="M24 27V68L34 76M43 83H127L139 73V20M48 13H112" stroke="#ceb1ff" strokeWidth="4" fill="none"/>
    <path d="M41 26H119M47 31H111" stroke="#211732" strokeWidth="4"/>
    <path d="M55 34Q48 55 85 43M67 34Q64 45 84 38" stroke="#f8ecff" strokeWidth="3" fill="none"/>
    <rect x="83" y="34" width="17" height="16" rx="4" fill="#34224a" stroke="#cfb4ff" strokeWidth="2"/>
    <path d="M107 35V50M114 35V50" stroke="#d4b8ff" strokeWidth="4"/>
    <path d="M43 54H125V69L118 74H49L43 68Z" fill="#22182f" stroke="#e9ddff" strokeWidth="2.5"/>
    <path d="M48 59H120M54 68H80" stroke="#c7a2ff" strokeWidth="3.5"/>
    <path d="M97 70 101 63M104 70 108 63M111 70 115 63" stroke="#c9bbdc" strokeWidth="3"/>
  </g>;
}

/** A screen, a small tower and a plant on it, as they stand on somebody's desk. */
function Mine({ glass }: { glass: string }) {
  return <g strokeLinejoin="round">
    <path d="M47 70H61L63 84H75V89H33V84H45Z" fill="#c6bed7"/>
    <rect x="8" y="21" width="92" height="53" rx="5" fill="#dfd5ec"/>
    <rect x="12" y="25" width="84" height="42" rx="2" fill={glass}/>
    <path d="M12 58Q34 38 56 51T96 44V67H12" fill="#74638e"/>
    <rect x="108" y="43" width="40" height="47" rx="4" fill="#453954" stroke="#baacce" strokeWidth="2"/>
    <path d="M115 51H141M115 57H141" stroke="#21182c" strokeWidth="3"/>
    <circle cx="128" cy="74" r="7" fill="#292237" stroke="#dfcdfb" strokeWidth="2"/>
    <path d="M128 31Q113 29 112 13 127 14 128 31ZM128 31Q129 9 142 5 147 22 128 31Z" fill="#a9c3b0"/>
    <path d="M119 29H137L134 42H122Z" fill="#e6d3c8"/>
  </g>;
}

const silhouettes = [Laptop, Desktop, Tower, Showcase, Mine];

export function Machine({ kind }: { kind: number }) {
  const id = useId();
  const Picture = silhouettes[kind] ?? Desktop;
  return <svg viewBox="0 0 160 100" className="pc-machine" aria-hidden="true">
    <defs>
      <linearGradient id={id} x2=".8" y2="1">
        <stop stopColor="#e9d8ff"/><stop offset="1" stopColor="#796492"/>
      </linearGradient>
    </defs>
    <Picture glass={`url(#${id})`} />
  </svg>;
}
