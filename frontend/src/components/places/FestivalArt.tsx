// Desenul hărții festivalului. Original, făcut de noi: un litoral fictiv, stilizat, nu la scară.
// Sudul e în stânga, marea e jos. Coordonatele sunt în viewBox 1000 × 640; map_xy din places.json e în procente din el.
const TREES = [
  [40, 90], [85, 60], [130, 110], [60, 170], [120, 230], [40, 270], [95, 310], [160, 290], [170, 40], [480, 30], [590, 45], [660, 60],
  [530, 130], [545, 220], [700, 230], [700, 130], [830, 60], [890, 90], [950, 60], [980, 130], [980, 260], [395, 290], [160, 360], [690, 25],
]
const DUNES = [[770, 480, 60], [870, 505, 80], [955, 480, 60], [30, 470, 55]]

export default function FestivalArt() {
  return (
    <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
      <defs>
        <linearGradient id="fm-land" x2="0" y2="1"><stop stopColor="#13293d" /><stop offset="1" stopColor="#1d4a45" /></linearGradient>
        <linearGradient id="fm-sand" x2="0" y2="1"><stop stopColor="#a9803f" /><stop offset="1" stopColor="#d8ae63" /></linearGradient>
        <linearGradient id="fm-sea" x2="0" y2="1"><stop stopColor="#0e7490" /><stop offset="1" stopColor="#0b2b4a" /></linearGradient>
        <linearGradient id="fm-beam" x2="0" y2="1"><stop stopColor="#fcd34d" stopOpacity="0" /><stop offset="1" stopColor="#fcd34d" stopOpacity=".55" /></linearGradient>
      </defs>

      <rect width="1000" height="640" fill="url(#fm-land)" />
      {/* drumul și aleile */}
      <g fill="none" strokeLinecap="round">
        <path d="M-10 25 C200 10 420 35 560 95 S860 130 1010 110" stroke="#334155" strokeWidth="20" />
        <path d="M-10 25 C200 10 420 35 560 95 S860 130 1010 110" stroke="#fcd34d" strokeOpacity=".5" strokeWidth="1.5" strokeDasharray="12 12" />
        <g stroke="#e8d5a9" strokeOpacity=".3" strokeWidth="9">
          <path d="M495 85 C460 160 480 240 480 400" />
          <path d="M885 125 C870 170 850 210 800 250 S735 330 720 410" />
          <path d="M335 200 C350 250 350 280 340 395" />
          <path d="M485 205 C420 220 400 205 360 190" />
          <path d="M625 225 C620 270 560 300 490 305" />
        </g>
      </g>

      {/* plaja, faleza, marea */}
      <path d="M0 425 C150 385 300 420 480 410 S800 395 1000 430 V640 H0Z" fill="url(#fm-sand)" />
      <path d="M0 418 C150 378 300 413 480 403 S800 388 1000 423" fill="none" stroke="#f5e6c4" strokeWidth="9" />
      <path d="M0 418 C150 378 300 413 480 403 S800 388 1000 423" fill="none" stroke="#8a6a35" strokeWidth="1.5" strokeDasharray="3 7" />
      {DUNES.map(([x, y, r]) => (
        <path key={x} d={`M${x - r} ${y} Q${x - r / 4} ${y - r * 0.7} ${x + r} ${y}Z`} fill="#e9c98a" fillOpacity=".55" />
      ))}
      <path d="M0 562 C140 535 260 575 420 560 S720 545 860 562 S960 555 1000 548 V640 H0Z" fill="#fff" fillOpacity=".75" />
      <path d="M0 569 C140 542 260 582 420 567 S720 552 860 569 S960 562 1000 555 V640 H0Z" fill="url(#fm-sea)" />
      <g fill="none" stroke="#7dd3fc" strokeOpacity=".45" strokeWidth="2.5" strokeLinecap="round">
        {[[60, 598], [210, 612], [350, 600], [520, 618], [640, 596], [790, 612], [910, 598]].map(([x, y]) => (
          <path key={x} d={`M${x} ${y} q12 -10 24 0 t24 0 t24 0`} />
        ))}
      </g>
      <g transform="translate(560 588)">
        <path d="M-22 10 H24 L16 22 H-14Z" fill="#f8fafc" /><path d="M0 8 V-30 L20 4Z" fill="#fbbf24" /><path d="M-3 8 V-22 L-16 4Z" fill="#f8fafc" />
      </g>

      {TREES.map(([x, y]) => (
        <g key={`${x}-${y}`}>
          <circle cx={x} cy={y} r="13" fill="#166534" /><circle cx={x - 3} cy={y - 4} r="8" fill="#22864a" />
        </g>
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
    </svg>
  )
}
