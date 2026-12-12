// Desenul simplu pentru planetele fără hartă proprie: parc, alei între zone, copaci. Se construiește din zonele lor.
interface Spot {
  slug: string
  planet: string
  x: number
  y: number
}

/** Pământul fiecărei planete, în nuanța închisă a culorii ei (planets.json). Una nouă primește un albastru neutru. */
const TINTS: Record<string, [string, string]> = {
  zenit: ['#15120c', '#1d1910'],
  brumar: ['#13121a', '#1b1926'],
  amurg: ['#161012', '#21161a'],
  crivat: ['#0e1419', '#141d25'],
}
const TREES = [[60, 70], [150, 40], [930, 80], [860, 40], [70, 560], [160, 600], [920, 560], [500, 40], [480, 605], [40, 320], [960, 330], [330, 60], [680, 600], [700, 50], [300, 590]]

export default function PlanetArt({ zones }: { zones: Spot[] }) {
  const [land, park] = TINTS[zones[0]?.planet] ?? ['#0f1316', '#151b20']
  const at = (z: Spot) => [z.x * 10, z.y * 6.4]
  return (
    <svg viewBox="0 0 1000 640" aria-hidden className="absolute inset-0 size-full">
      <rect width="1000" height="640" fill={land} />
      <g fill={park}>{TREES.map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="26" />)}</g>
      <g fill="none" strokeLinecap="round">
        <g stroke="#2a3139" strokeWidth="12">
          {zones.flatMap((a, i) => zones.slice(i + 1).map((b) => <path key={`${a.slug}-${b.slug}`} d={`M${at(a)} L${at(b)}`} />))}
        </g>
        <g stroke="#20262d" strokeWidth="8">
          {zones.flatMap((a, i) => zones.slice(i + 1).map((b) => <path key={`${a.slug}-${b.slug}`} d={`M${at(a)} L${at(b)}`} />))}
        </g>
      </g>
    </svg>
  )
}
