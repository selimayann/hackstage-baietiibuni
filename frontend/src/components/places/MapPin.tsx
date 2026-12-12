import type { LucideIcon } from 'lucide-react'
import { cn } from '../ui'

interface Props {
  name: string
  /** felul locului, pentru cititoarele de ecran */
  kind: string
  color: string
  icon: LucideIcon
  /** vârful pinului, în procente din desen */
  at: [number, number]
  small?: boolean
  chosen?: boolean
  /** eticheta stă mereu pe hartă, nu doar la hover */
  named?: boolean
  /** în plus față de nume, de exemplu minutele până acolo */
  note?: string
  /** unde stă numele când locul e ales; ruta îl poate cere dedesubt */
  labelBelow?: boolean
  onSelect: () => void
}

/** Pin în formă de picătură, cu vârful exact pe loc. Ținta de atins are mereu cel puțin 32 px. */
export default function MapPin({ name, kind, color, icon: Icon, at: [x, y], small, chosen, named, note, labelBelow, onSelect }: Props) {
  const below = labelBelow || y < 15
  return (
    <button
      type="button"
      aria-pressed={chosen}
      aria-label={`${name}, ${kind}`}
      onClick={onSelect}
      style={{ left: `${x}%`, top: `${y}%` }}
      className={cn(
        'group absolute flex h-10 w-8 -translate-x-1/2 -translate-y-full items-end justify-center rounded-full hover:z-30 focus-visible:z-30',
        chosen ? 'z-30' : named ? 'z-[5]' : small ? 'z-[1]' : 'z-[3]',
      )}
    >
      <span aria-hidden className="absolute -bottom-1 h-1.5 w-4 rounded-full bg-black/45 blur-[2px]" />
      <span
        className={cn(
          'relative block origin-bottom transition-transform duration-200 group-hover:scale-120 motion-reduce:transition-none',
          chosen ? 'w-11 group-hover:scale-100' : small ? 'w-[1.4rem]' : 'w-[1.85rem]',
        )}
      >
        <svg viewBox="0 0 32 40" aria-hidden className="block w-full overflow-visible">
          <path d="M16 39C13 32 2 26 2 15.5a14 14 0 0 1 28 0C30 26 19 32 16 39Z" fill={color} stroke={chosen ? '#fbbf24' : '#fff'} strokeWidth={chosen ? 3 : 2} strokeLinejoin="round" />
        </svg>
        <Icon aria-hidden className="absolute top-[39%] left-1/2 size-[54%] -translate-x-1/2 -translate-y-1/2 text-white" strokeWidth={2.4} />
      </span>
      <span
        className={cn(
          'pointer-events-none absolute rounded-full px-2.5 py-0.5 whitespace-nowrap',
          chosen ? 'bg-primary text-sm font-bold text-on-primary' : 'map-label text-xs font-semibold',
          !chosen && !named && 'opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none',
          below ? 'top-full mt-2' : chosen ? 'bottom-full mb-5' : 'bottom-full mb-2',
          x < 12 ? 'left-0' : x > 88 ? 'right-0' : '',
        )}
      >
        {name}{note && ` · ${note}`}
      </span>
    </button>
  )
}
