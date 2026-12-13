// Propunerile lui Helios, folosite de fereastra de chat (AssistantWidget) și de pagina /zirka:
// plăcile „Merge și fără semnal” și „Te mai pot ajuta cu”, după fiecare răspuns.
import { Backpack, Bus, Droplets, HeartPulse, MapPin, Music, Siren, Ticket, Toilet, Users, WifiOff } from 'lucide-react'
import { OFFLINE_SUGGESTIONS } from './offline'

const OFFLINE_ICONS: Record<(typeof OFFLINE_SUGGESTIONS)[number]['icon'], typeof MapPin> = {
  sos: Siren,
  water: Droplets,
  toilet: Toilet,
  medical: HeartPulse,
  friends: Users,
  music: Music,
  ticket: Ticket,
  bus: Bus,
  rules: Backpack,
  meet: MapPin,
}

/** Ce știe Helios și fără semnal: plăci mari, ușor de nimerit cu degetul. */
export function OfflineTiles({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <section aria-label="Merge și fără semnal">
      <h3 className="mb-2.5 flex items-center gap-2 px-1 text-sm font-bold text-muted">
        <WifiOff className="size-4" aria-hidden />
        Merge și fără semnal
      </h3>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {OFFLINE_SUGGESTIONS.map((o) => {
          const Icon = OFFLINE_ICONS[o.icon]
          const sos = o.icon === 'sos'
          return (
            <button
              key={o.label}
              type="button"
              onClick={() => onPick(o.prompt)}
              className={`zirka-chip flex min-h-14 items-center gap-2.5 rounded-[18px] px-3 py-2.5 text-left text-sm font-semibold leading-tight focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none ${
                sos ? 'bg-danger/15 text-danger hover:bg-danger/25' : 'bg-canvas text-ink ring-1 ring-white/5 hover:ring-wave/60'
              }`}
            >
              <Icon className={`size-5 shrink-0 ${sos ? '' : 'text-wave'}`} aria-hidden />
              {o.label}
            </button>
          )
        })}
      </div>
    </section>
  )
}

export function FollowUps({ items, onPick, className = '' }: { items: string[]; onPick: (prompt: string) => void; className?: string }) {
  if (!items.length) return null
  return (
    <div className={`zirka-msg ${className}`}>
      <p className="mb-2 text-xs font-bold text-faint">Vă mai pot ajuta cu</p>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] lg:mx-0 lg:flex-wrap lg:overflow-visible lg:px-0">
        {items.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPick(p)}
            className="zirka-chip min-h-10 shrink-0 rounded-full bg-subtle px-4 py-2 text-sm text-ink hover:bg-line-strong/60 focus-visible:ring-2 focus-visible:ring-focus focus-visible:outline-none"
          >
            {p}
          </button>
        ))}
      </div>
    </div>
  )
}
