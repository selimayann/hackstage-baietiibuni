// Desenul simplu pentru planetele fără hartă proprie: parc, alei între zone, copaci. Se construiește din zonele lor.
import Trees from './Trees'

interface Spot {
  slug: string
  planet: string
  x: number
  y: number
}

/** Pământul fiecărei planete, în nuanța închisă a culorii ei (planets.json). Una nouă primește un albastru neutru. */
const TINTS: Record<string, [string, string]> = {
  zenit: ['#2a1c08', '#4a3210'],
  brumar: ['#1e1838', '#352a60'],
  amurg: ['#33121f', '#5a2333'],
  crivat: ['#0f2238', '#1f4264'],
}
const TREES = [[60, 70], [150, 40], [930, 80], [860, 40], [70, 560], [160, 600], [920, 560], [500, 40], [480, 605], [40, 320], [960, 330], [330, 60], [680, 600], [700, 50], [300, 590]]

export default function PlanetArt({ zones }: { zones: Spot[] }) {
  const [top, bottom] = TINTS[zones[0]?.planet] ?? ['#0f172a', '#1e3a5f']
  const at = (z: Spot) => [z.x * 10, z.y * 6.4]
  return (
    <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
      <defs><linearGradient id="pa-land" x2="0" y2="1"><stop stopColor={top} /><stop offset="1" stopColor={bottom} /></linearGradient><radialGradient id="pa-glow" cx="1" cy=".9" r="1"><stop stopColor="#fb923c" stopOpacity=".3" /><stop offset="1" stopColor="#fb923c" stopOpacity="0" /></radialGradient></defs>
      <rect width="1000" height="640" fill="url(#pa-land)" />
      <g fill="none" stroke="#e8d5a9" strokeOpacity=".3" strokeWidth="10" strokeLinecap="round">
        {zones.flatMap((a, i) => zones.slice(i + 1).map((b) => <path key={`${a.slug}-${b.slug}`} d={`M${at(a)} L${at(b)}`} />))}
      </g>
      <Trees at={TREES} />
      <rect width="1000" height="640" fill="url(#pa-glow)" />
    </svg>
  )
}
