// Desenul hărții festivalului. Original, făcut de noi: un litoral fictiv, stilizat, nu la scară.
// Sudul e în stânga, marea e jos. Coordonatele sunt în viewBox 1000 × 640; map_xy din places.json e în procente din el.
import { ALLEYS, curvePath, PROMENADE, ROAD } from './route'
import Trees from './Trees'

const TREES = [
  [40, 90], [85, 60], [130, 110], [60, 170], [120, 230], [40, 270], [95, 310], [160, 290], [170, 40], [480, 30], [590, 45], [660, 60],
  [530, 130], [545, 220], [700, 230], [700, 130], [830, 60], [890, 90], [950, 60], [980, 130], [980, 260], [395, 290], [160, 360], [690, 25],
]
const DUNES = [[770, 480, 60], [870, 505, 80], [955, 480, 60], [30, 470, 55]]
/** Pete mai deschise de iarbă, ca terenul să nu fie o singură culoare. */
const MEADOWS = [[150, 170, 190, 110], [480, 330, 210, 80], [760, 220, 180, 90], [930, 330, 150, 90]]
const LAMPS = [[490, 130], [478, 280], [868, 180], [748, 300], [345, 250], [200, 390], [420, 408], [620, 396], [900, 402]]

export default function FestivalArt() {
  return (
    <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
      <defs>
        <linearGradient id="fm-land" x2="0" y2="1"><stop stopColor="#1b2f4b" /><stop offset=".5" stopColor="#20514a" /><stop offset="1" stopColor="#3b6a45" /></linearGradient>
        <linearGradient id="fm-sand" x2="0" y2="1"><stop stopColor="#c08d50" /><stop offset=".6" stopColor="#e2b273" /><stop offset="1" stopColor="#f0c98f" /></linearGradient>
        <linearGradient id="fm-sea" x2="1" y2=".25"><stop stopColor="#0b4a6e" /><stop offset=".5" stopColor="#1f6f8b" /><stop offset=".8" stopColor="#c2648a" /><stop offset="1" stopColor="#f98f5a" /></linearGradient>
        <radialGradient id="fm-dusk" cx="1" cy="1" r="1.05"><stop stopColor="#ff8a4c" stopOpacity=".5" /><stop offset=".45" stopColor="#e5588a" stopOpacity=".2" /><stop offset="1" stopColor="#3b2a7a" stopOpacity=".12" /></radialGradient>
        <radialGradient id="fm-meadow"><stop stopColor="#4c9a62" stopOpacity=".38" /><stop offset="1" stopColor="#4c9a62" stopOpacity="0" /></radialGradient>
        <radialGradient id="fm-lamp"><stop stopColor="#ffd98a" stopOpacity=".75" /><stop offset=".25" stopColor="#ffc861" stopOpacity=".3" /><stop offset="1" stopColor="#ffc861" stopOpacity="0" /></radialGradient>
        <radialGradient id="fm-shadow"><stop stopColor="#020617" stopOpacity=".6" /><stop offset=".6" stopColor="#020617" stopOpacity=".35" /><stop offset="1" stopColor="#020617" stopOpacity="0" /></radialGradient>
        <pattern id="fm-grain" width="26" height="22" patternUnits="userSpaceOnUse"><g fill="#8a5f2c" fillOpacity=".4"><circle cx="3" cy="4" r=".9" /><circle cx="14" cy="9" r=".7" /><circle cx="22" cy="3" r=".8" /><circle cx="8" cy="17" r=".8" /><circle cx="19" cy="18" r=".9" /></g><g fill="#fff3d6" fillOpacity=".5"><circle cx="9" cy="8" r=".8" /><circle cx="24" cy="12" r=".7" /><circle cx="2" cy="13" r=".7" /></g></pattern>
        <linearGradient id="fm-beam" x2="0" y2="1"><stop stopColor="#fcd34d" stopOpacity="0" /><stop offset="1" stopColor="#fcd34d" stopOpacity=".55" /></linearGradient>
      </defs>

      <rect width="1000" height="640" fill="url(#fm-land)" />
      {MEADOWS.map(([x, y, rx, ry]) => <ellipse key={x} cx={x} cy={y} rx={rx} ry={ry} fill="url(#fm-meadow)" />)}
      {/* drumul și aleile */}
      <g fill="none" strokeLinecap="round">
        <path d={curvePath(ROAD)} stroke="#020617" strokeOpacity=".3" strokeWidth="27" />
        <path d={curvePath(ROAD)} stroke="#475569" strokeWidth="20" />
        <path d={curvePath(ROAD)} stroke="#fcd34d" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="12 12" />
        <g stroke="#020617" strokeOpacity=".2" strokeWidth="14">
          {ALLEYS.map((a) => <path key={a[0].join()} d={curvePath(a)} />)}
        </g>
        <g stroke="#c9b58c" strokeWidth="9">
          {ALLEYS.map((a) => <path key={a[0].join()} d={curvePath(a)} />)}
        </g>
      </g>

      {/* plaja, faleza, marea */}
      <path d="M0 425 C150 385 300 420 480 410 S800 395 1000 430 V640 H0Z" fill="url(#fm-sand)" />
      <path d="M0 425 C150 385 300 420 480 410 S800 395 1000 430 V640 H0Z" fill="url(#fm-grain)" />
      <path d={curvePath(PROMENADE)} fill="none" stroke="#f5e6c4" strokeWidth="9" />
      <path d={curvePath(PROMENADE)} fill="none" stroke="#8a6a35" strokeWidth="1.5" strokeDasharray="3 7" />
      {DUNES.map(([x, y, r]) => (
        <g key={x}>
          <path d={`M${x - r} ${y} Q${x - r / 4} ${y - r * 0.7} ${x + r} ${y}Z`} fill="#f7dca6" fillOpacity=".7" />
          <path d={`M${x - r} ${y} Q${x - r / 4} ${y - r * 0.7} ${x - r / 8} ${y - r * 0.36} Q${x - r / 3} ${y - r * 0.1} ${x - r / 8} ${y}Z`} fill="#8a5f2c" fillOpacity=".22" />
        </g>
      ))}
      <path d="M0 552 C140 525 260 565 420 550 S720 535 860 552 S960 545 1000 538 V640 H0Z" fill="#8a5f2c" fillOpacity=".35" />
      <path d="M0 562 C140 535 260 575 420 560 S720 545 860 562 S960 555 1000 548 V640 H0Z" fill="#fff" fillOpacity=".75" />
      <path d="M0 569 C140 542 260 582 420 567 S720 552 860 569 S960 562 1000 555 V640 H0Z" fill="url(#fm-sea)" />
      {[[[60, 590], [350, 586], [640, 588], [910, 586]], [[-20, 616], [210, 610], [500, 618], [790, 608], [970, 620]]].map((row, i) => (
        <g key={i} fill="none" stroke="#fff" strokeOpacity={i ? 0.28 : 0.45} strokeWidth="2.5" strokeLinecap="round" className={i ? 'map-waves map-waves--slow' : 'map-waves'}>
          {row.map(([x, y]) => <path key={x} d={`M${x} ${y} q12 -8 24 0 t24 0 t24 0`} />)}
        </g>
      ))}
      <g transform="translate(560 588)">
        <ellipse cy="24" rx="34" ry="6" fill="#020617" fillOpacity=".3" />
        <path d="M-22 10 H24 L16 22 H-14Z" fill="#f8fafc" /><path d="M0 8 V-30 L20 4Z" fill="#fbbf24" /><path d="M-3 8 V-22 L-16 4Z" fill="#f8fafc" />
      </g>

      <Trees at={TREES} />
      {LAMPS.map(([x, y]) => <g key={`${x}-${y}`}><circle cx={x} cy={y} r="30" fill="url(#fm-lamp)" /><circle cx={x} cy={y} r="2.2" fill="#fff3d0" /></g>)}

      {/* umbrele moi de sub repere: soarele apune în dreapta, deci cad spre stânga */}
      {[[846, 362, 112, 24], [172, 492, 84, 17], [325, 352, 92, 34], [532, 470, 88, 17], [325, 176, 100, 36], [616, 206, 82, 20]].map(([x, y, rx, ry]) => (
        <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={rx} ry={ry} fill="url(#fm-shadow)" />
      ))}

      {/* Scena Dunelor */}
      <g transform="translate(860 320)">
        {[-50, -25, 25, 50].map((a) => <path key={a} d="M-9 -110 H9 L3 -20 H-3Z" fill="url(#fm-beam)" transform={`rotate(${a} 0 -20)`} />)}
        <path d="M-68 34 V-22 L0 -56 L68 -22 V34Z" fill="#0f172a" stroke="#fbbf24" strokeWidth="4" strokeLinejoin="round" />
        <path d="M-50 22 V-14 L0 -38 L50 -14 V22Z" fill="#7c3aed" /><circle cy="-2" r="13" fill="#fcd34d" />
        <path d="M-78 34 H78 V44 H-78Z" fill="#334155" />
        <path d="M-84 34 V-6 H-72 V34Z M72 34 V-6 H84 V34Z" fill="#475569" />
      </g>
      {/* Scena Plajei */}
      <g transform="translate(185 455)">
        <path d="M-54 30 Q0 -78 54 30Z" fill="#0f172a" stroke="#38bdf8" strokeWidth="4" />
        <path d="M-36 28 Q0 -44 36 28Z" fill="#0e7490" /><path d="M-22 14 q11 -12 22 0 t22 0" fill="none" stroke="#fff" strokeWidth="4" strokeLinecap="round" />
        <path d="M-62 28 H62 V37 H-62Z" fill="#7c5a2b" />
      </g>
      {/* Curtea cu Nuci */}
      <g transform="translate(335 330)">
        <ellipse cy="14" rx="66" ry="32" fill="#3f3a2a" />
        {[-34, 0, 34].map((x) => <g key={x}><rect x={x - 12} y="10" width="24" height="7" rx="2" fill="#d6a76c" /><path d={`M${x - 14} 22 H${x + 14} M${x - 14} 5 H${x + 14}`} stroke="#8a6a35" strokeWidth="3" /></g>)}
        {[-50, 50].map((x) => <g key={x}><rect x={x - 3} y="-14" width="6" height="24" fill="#78532a" /><circle cx={x} cy="-26" r="22" fill="#15803d" /><circle cx={x - 5} cy="-32" r="12" fill="#22a35a" /></g>)}
        <path d="M-40 -18 Q0 8 40 -18" fill="none" stroke="#f5e6c4" strokeWidth="1.5" />
        {[[-26, -11], [-9, -6], [9, -6], [26, -11]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="4" fill="#fcd34d" />)}
      </g>
      {/* Faleza Valurilor */}
      <g transform="translate(545 440)">
        {[[-38, '#fb7185'], [38, '#38bdf8']].map(([x, c]) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <rect x="-22" y="-8" width="44" height="32" rx="3" fill="#f8fafc" /><path d="M-26 -8 L-20 -26 H20 L26 -8Z" fill={c as string} />
            <path d="M-9 -8 L-7 -26 M9 -8 L7 -26" stroke="#fff" strokeWidth="6" /><rect x="-15" y="0" width="30" height="11" fill="#0f172a" />
          </g>
        ))}
        <path d="M0 24 V-40" stroke="#e2e8f0" strokeWidth="3" /><path d="M0 -40 L22 -32 L0 -24Z" fill="#fbbf24" />
      </g>
      {/* Camping Pescărușul */}
      <g transform="translate(335 145)">
        <ellipse cy="10" rx="84" ry="42" fill="#2f6b45" />
        {[[-52, 4, '#fb923c'], [-12, -16, '#38bdf8'], [32, -6, '#f472b6'], [-22, 28, '#fbbf24'], [26, 30, '#a78bfa']].map(([x, y, c]) => (
          <g key={x} transform={`translate(${x} ${y})`}><path d="M-19 12 L0 -17 L19 12Z" fill={c as string} /><path d="M-6 12 L0 -5 L6 12Z" fill="#0f172a" /></g>
        ))}
      </g>
      {/* Terenurile de padel */}
      <g transform="translate(625 170)">
        {[-33, 33].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}><rect x="-28" y="-32" width="56" height="64" rx="3" fill="#2563eb" stroke="#e2e8f0" strokeWidth="2.5" /><path d="M-28 0 H28 M0 -17 V17 M-28 -17 H28 M-28 17 H28" stroke="#e2e8f0" strokeWidth="1.5" /></g>
        ))}
      </g>
      {/* lumina de apus, peste tot desenul */}
      <rect width="1000" height="640" fill="url(#fm-dusk)" />
    </svg>
  )
}
