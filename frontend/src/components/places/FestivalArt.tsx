// Desenul hărții festivalului. Original, făcut de noi: un litoral fictiv, stilizat, nu la scară.
// Sudul e în stânga, marea e jos. Coordonatele sunt în viewBox 1000 × 640; map_xy din places.json e în procente din el.
// Stilul e al unei hărți de aplicație pe fundal închis: suprafețe plate, linii de grosimi constante, accente puține.
import { ALLEYS, curvePath, PROMENADE, ROAD } from './route'

/** Tonurile hărții: pământ, parc, alei, nisip, mare. Plate, fără degradeuri. */
const C = {
  land: '#0f1316',
  park: '#10171a',
  canopy: '#142019',
  plaza: '#161b20',
  road: '#1f262d',
  roadLine: '#353e47',
  walk: '#232a31',
  walkEdge: '#2d353e',
  sand: '#211e18',
  sandWet: '#29251d',
  board: '#3a3327',
  sea: '#0a1820',
  seaDeep: '#08131a',
  foam: '#5ad8f2',
  label: '#4b545c',
  seaLabel: '#2b5262',
}

/** Petice de parc între alei: contururi netede, ca pe o hartă de oraș. */
const PARKS = [
  'M30 78 C70 60 150 58 180 80 C200 100 190 150 170 200 C150 250 120 300 90 320 C55 335 28 310 24 270 C18 200 14 120 30 78Z',
  'M470 30 C520 22 600 30 650 52 C680 70 670 100 640 110 C590 118 560 112 530 100 C495 85 455 60 470 30Z',
  'M520 130 C560 118 590 135 580 175 C572 215 570 245 540 250 C515 252 505 220 508 185 C510 160 505 138 520 130Z',
  'M680 110 C720 95 760 110 760 150 C760 190 740 240 700 250 C670 255 660 215 665 180 C668 150 660 120 680 110Z',
  'M800 30 C860 22 960 30 990 55 C1000 90 995 200 985 270 C960 280 930 240 920 200 C905 150 860 120 820 95 C790 75 780 45 800 30Z',
]
/** Coroane de copaci, discrete: doar textură peste parcuri. */
const TREES = [
  [48, 96, 16], [92, 80, 12], [140, 112, 14], [70, 172, 15], [120, 236, 13], [52, 276, 14], [96, 318, 12], [160, 296, 11],
  [505, 50, 13], [560, 62, 11], [612, 70, 12], [540, 160, 11], [552, 214, 12], [700, 140, 12], [716, 214, 13],
  [838, 60, 13], [890, 84, 14], [948, 62, 12], [968, 130, 13], [962, 226, 12], [160, 372, 10], [402, 286, 10],
]

export default function FestivalArt() {
  return (
    <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full" shapeRendering="geometricPrecision">
      <rect width="1000" height="640" fill={C.land} />

      {/* parcuri și copaci */}
      <g fill={C.park}>{PARKS.map((d) => <path key={d} d={d} />)}</g>
      <g fill={C.canopy}>{TREES.map(([x, y, r]) => <circle key={`${x}-${y}`} cx={x} cy={y} r={r} />)}</g>

      {/* drumul de coastă: margine, carosabil, linia din mijloc */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        <path d={curvePath(ROAD)} stroke="#0b0e10" strokeWidth="26" />
        <path d={curvePath(ROAD)} stroke={C.road} strokeWidth="22" />
        <path d={curvePath(ROAD)} stroke={C.roadLine} strokeWidth="1.5" strokeDasharray="14 12" />
        {/* aleile pietonale */}
        <g stroke={C.walkEdge} strokeWidth="12">{ALLEYS.map((a) => <path key={a[0].join()} d={curvePath(a)} />)}</g>
        <g stroke={C.walk} strokeWidth="8">{ALLEYS.map((a) => <path key={a[0].join()} d={curvePath(a)} />)}</g>
      </g>

      {/* plaja: nisip uscat, nisip ud lângă apă */}
      <path d="M0 425 C150 385 300 420 480 410 S800 395 1000 430 V640 H0Z" fill={C.sand} />
      <path d="M0 540 C140 515 260 552 420 540 S720 526 860 542 S960 536 1000 530 V640 H0Z" fill={C.sandWet} />

      {/* faleza: promenada de lemn */}
      <g fill="none" strokeLinecap="round">
        <path d={curvePath(PROMENADE)} stroke="#0b0e10" strokeWidth="16" />
        <path d={curvePath(PROMENADE)} stroke={C.board} strokeWidth="12" />
        <path d={curvePath(PROMENADE)} stroke="#2c271e" strokeWidth="12" strokeDasharray="1.5 9" />
      </g>

      {/* marea: țărmul, o bandă de adânc, linia de spumă */}
      <path d="M0 569 C140 542 260 582 420 567 S720 552 860 569 S960 562 1000 555 V640 H0Z" fill={C.sea} />
      <path d="M0 612 C160 596 300 622 470 610 S780 598 1000 606 V640 H0Z" fill={C.seaDeep} />
      <path d="M0 569 C140 542 260 582 420 567 S720 552 860 569 S960 562 1000 555" fill="none" stroke={C.foam} strokeOpacity=".45" strokeWidth="1.5" />
      <path d="M0 580 C140 553 260 593 420 578 S720 563 860 580 S960 573 1000 566" fill="none" stroke={C.foam} strokeOpacity=".14" strokeWidth="1" />
      {/* geamandurile zonei de înot */}
      <g fill="#ffd84a">{[90, 250, 400, 640, 790, 930].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 597 : 593} r="2.5" />)}</g>
      <text x="500" y="628" textAnchor="middle" fill={C.seaLabel} fontSize="13" fontWeight="600" letterSpacing="9">MAREA</text>

      {/* etichete de context */}
      <g fill={C.label} fontSize="11" fontWeight="600" letterSpacing="3">
        <text x="250" y="30" transform="rotate(-2 250 30)">DRUMUL DE COASTĂ</text>
        <text x="742" y="512">PLAJA</text>
      </g>

      {/* Scena Dunelor: scena mare, cu evantaiul de public în fața ei */}
      <g transform="translate(860 320)">
        <path d="M-46 -14 L-80 50 Q0 80 80 50 L46 -14Z" fill="#ff6fae" fillOpacity=".07" />
        <path d="M-58 22 Q0 44 58 22 M-70 40 Q0 66 70 40" fill="none" stroke="#ff6fae" strokeOpacity=".18" strokeWidth="1.5" />
        <rect x="-50" y="-42" width="100" height="30" rx="8" fill="#1d2228" stroke="#ff6fae" strokeWidth="2" />
        <rect x="-8" y="28" width="16" height="10" rx="3" fill="#2a3037" />
      </g>
      {/* Scena Plajei: o scoică pe nisip, cu publicul spre mare */}
      <g transform="translate(185 455)">
        <path d="M-36 -2 L-60 44 Q0 64 60 44 L36 -2Z" fill="#5ad8f2" fillOpacity=".07" />
        <path d="M-38 -2 A38 30 0 0 1 38 -2Z" fill="#1d2228" stroke="#5ad8f2" strokeWidth="2" strokeLinejoin="round" />
        <path d="M-22 -2 A22 17 0 0 1 22 -2" fill="none" stroke="#5ad8f2" strokeOpacity=".4" strokeWidth="1.5" />
      </g>
      {/* Curtea cu Nuci: piațeta cu mese */}
      <g transform="translate(335 330)">
        <rect x="-62" y="-30" width="124" height="66" rx="18" fill={C.plaza} />
        <rect x="-62" y="-30" width="124" height="66" rx="18" fill="none" stroke="#ff7a59" strokeOpacity=".35" strokeWidth="1.5" />
        <g fill="#2a3037">{[-36, -12, 12, 36].flatMap((x) => [-8, 14].map((y) => <rect key={`${x}${y}`} x={x - 7} y={y - 4} width="14" height="8" rx="3" />))}</g>
        <g fill={C.canopy}><circle cx="-62" cy="-26" r="16" /><circle cx="62" cy="-26" r="16" /></g>
      </g>
      {/* Faleza Valurilor: chioșcurile de pe promenadă */}
      <g transform="translate(545 440)">
        {[-38, 38].map((x) => (
          <g key={x}>
            <rect x={x - 22} y="-16" width="44" height="28" rx="8" fill="#2a2f35" stroke="#ffd84a" strokeOpacity=".7" strokeWidth="2" />
            <path d={`M${x - 12} -4 H${x + 12}`} stroke="#ffd84a" strokeOpacity=".5" strokeWidth="2" strokeLinecap="round" />
          </g>
        ))}
      </g>
      {/* Camping Pescărușul: câmpul cu parcele de corturi */}
      <g transform="translate(335 145)">
        <path d="M-88 -10 C-84 -44 -30 -52 20 -48 C70 -44 92 -24 88 8 C84 40 40 54 -10 52 C-60 50 -92 30 -88 -10Z" fill="#121c17" stroke="#d6ff3d" strokeOpacity=".25" strokeWidth="1.5" />
        <g fill="#25342b">
          {[-56, -30, -4, 22, 48].flatMap((x, i) => [-24, 2, 28].map((y) => <path key={`${x}${y}`} d={`M${x - 9} ${y + 7 + (i % 2) * 2} L${x} ${y - 7 + (i % 2) * 2} L${x + 9} ${y + 7 + (i % 2) * 2}Z`} strokeLinejoin="round" />))}
        </g>
      </g>
      {/* Terenurile de padel */}
      <g transform="translate(625 170)">
        {[-32, 32].map((x) => (
          <g key={x} transform={`translate(${x} 0)`}>
            <rect x="-26" y="-34" width="52" height="68" rx="4" fill="#0f2129" />
            <g fill="none" stroke="#5ad8f2" strokeOpacity=".55" strokeWidth="1.5">
              <rect x="-26" y="-34" width="52" height="68" rx="4" />
              <path d="M-26 0 H26 M0 -20 V20 M-26 -20 H26 M-26 20 H26" />
            </g>
          </g>
        ))}
      </g>
    </svg>
  )
}
