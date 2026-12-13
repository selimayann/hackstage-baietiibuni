// Owner: Ayan. Partea de sus a paginii Acasă: planeta pe care ești, mare, și celelalte favorite lângă ea.
// Glisezi (sau apeși săgețile, ori o planetă din lateral) și planetele se rotesc în adâncime, în 3D;
// aplicația se mută pe planeta din față. Toate planetele sunt în galaxie, deschisă cu „Toată galaxia”.
import { ArrowRight, ChevronLeft, ChevronRight, Orbit, Ticket } from 'lucide-react'
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Planet } from '../../api/types'
import { planetDates } from '../hud/people'
import './galaxy.css'
import { MAIN_PLANET } from './favorites'
import PlanetOrb, { seedOf } from './PlanetOrb'

export default function PlanetHero({ galaxyName, planets, favorites, current, onChoose, onOpenGalaxy, ticketHref, ticketLabel, children }: {
  galaxyName: string | null
  planets: Planet[]
  /** slug-urile favorite, în ordine */
  favorites: string[]
  current: string
  onChoose: (slug: string) => void
  /** biletul evenimentului principal, pentru planeta principală */
  ticketHref?: string
  /** deschide toată galaxia */
  onOpenGalaxy: () => void
  /** textul butonului de bilete, de exemplu „Bilete de la 161 RON” */
  ticketLabel?: string
  /** conținut în plus sub butoane (ce urmează, numărătoarea) */
  children?: ReactNode
}) {
  const shown = favorites.map((s) => planets.find((p) => p.slug === s)).filter((p): p is Planet => !!p)
  const index = Math.max(0, shown.findIndex((p) => p.slug === current))
  const planet = shown[index]
  const drag = useRef<{ x: number; moved: boolean } | null>(null)

  const go = (to: number) => { if (shown[to]) onChoose(shown[to].slug) }
  const onDown = (e: PointerEvent) => { drag.current = { x: e.clientX, moved: false } }
  const onUp = (e: PointerEvent) => {
    const d = drag.current
    drag.current = null
    if (!d) return
    const dx = e.clientX - d.x
    if (Math.abs(dx) < 40) return
    d.moved = true
    go(index + (dx < 0 ? 1 : -1))
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight') go(index + 1)
    if (e.key === 'ArrowLeft') go(index - 1)
  }

  const live = planet?.status === 'live'
  return (
    <section className="gx-part relative z-10 flex min-h-[92vh] flex-col justify-end" aria-label="Planeta ta">
      <div className="mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-2 px-4 pb-12 pt-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-8 lg:pb-16 lg:pt-24">
        {/* planetele: pe telefon sus, pe ecran mare în dreapta */}
        <div className="relative min-w-0 lg:order-2">
          <div className="gx-flow" onPointerDown={onDown} onPointerUp={onUp} onPointerCancel={() => { drag.current = null }} onKeyDown={onKey}
            role="group" aria-roledescription="selector de planete" aria-label="Planetele tale favorite">
            {shown.map((p, i) => {
              const d = i - index
              const far = Math.abs(d)
              const style = {
                '--i': i,
                // planetele stau pe un arc care se depărtează de privitor: cea din față e mare, vecinele mai mici și mai în spate
                transform: `translate3d(${d * 66}%, ${far ? -4 * far : 0}%, ${-far * 320}px) scale(${far ? 0.74 : 1})`,
                opacity: far > 2 ? 0 : far === 2 ? 0.35 : 1,
                filter: far ? 'brightness(0.6)' : undefined,
                zIndex: 10 - far,
                pointerEvents: far > 2 ? 'none' : undefined,
              } as CSSProperties
              return (
                <button key={p.slug} type="button" className="gx-flow-item" style={style} onClick={() => far && onChoose(p.slug)}
                  aria-current={far ? undefined : 'true'} tabIndex={far > 1 ? -1 : 0}
                  aria-label={far ? `Mergi pe planeta ${p.name}, ${p.city}` : `Ești pe planeta ${p.name}, ${p.city}`}>
                  <span className="gx-arrive" style={{ '--i': i } as CSSProperties}>
                    <PlanetOrb color={p.color} look={p.look} ring={p.ring} moons={far ? 0 : p.moons} aura={p.slug === MAIN_PLANET} logo={p.logo} seed={seedOf(p.slug)} spin={far ? 90 : 55} paused={far > 2}
                      // planetele din lateral se văd la ~57% (far 1) și ~47% (far 2) din mărime: scară 0,74 și depărtarea din perspectivă
                      res={far === 0 ? 1 : far === 1 ? 0.6 : 0.5} />
                  </span>
                </button>
              )
            })}
          </div>
          {/* săgețile stau sub planete, lângă puncte: titlul mare nu le mai acoperă. Pe telefon rămân doar punctele:
              planeta se schimbă glisând cu degetul sau atingând planeta de alături. `!` e necesar, fiindcă
              .gx-arrow își pune singură `display: grid` în galaxy.css, în afara straturilor Tailwind. */}
          {shown.length > 1 && (
            <div className="relative z-20 mt-1 flex items-center justify-center gap-4 max-sm:py-3">
              <button type="button" className="gx-arrow max-sm:!hidden" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Planeta dinainte"><ChevronLeft size={22} aria-hidden="true" /></button>
              <div className="flex gap-2.5" aria-hidden="true">
                {shown.map((p, i) => <span key={p.slug} className={`gx-dot ${i === index ? 'is-on' : ''}`} />)}
              </div>
              <button type="button" className="gx-arrow max-sm:!hidden" onClick={() => go(index + 1)} disabled={index === shown.length - 1} aria-label="Planeta următoare"><ChevronRight size={22} aria-hidden="true" /></button>
            </div>
          )}
        </div>

        {/* textul planetei din față */}
        <div className="relative z-10 min-w-0 lg:order-1" aria-live="polite">
          <p className="text-sm font-semibold text-white/70">
            {galaxyName ? `Galaxia ${galaxyName}` : 'Galaxia'} · <span style={{ color: 'var(--gc)' }}>planeta ta</span>
          </p>
          {planet ? (
            <div key={planet.slug}>
              <h1 className={`gx-name-wrap mt-3 font-black uppercase leading-[0.9] tracking-tighter ${planet.name.length > 9 ? 'text-5xl sm:text-7xl lg:text-8xl' : 'text-6xl sm:text-8xl lg:text-9xl'}`}>
                <span className="gx-name">{planet.name}</span>
              </h1>
              <p className="gx-fade mt-4 text-lg font-bold">
                {planet.kind === 'festival' ? 'Festival' : 'Concert mare'} · {planet.city} · {planetDates(planet)}
              </p>
              <p className="gx-fade mt-1 max-w-xl text-white/75">{planet.tagline}</p>
              {planet.owner_name && <p className="gx-fade mt-1 text-sm text-white/60">Planeta lui {planet.owner_name}</p>}
              <div className="gx-fade mt-7 flex flex-wrap items-center gap-3">
                {live ? (
                  <Link to={ticketHref ? ticketHref : `/evenimente?planet=${planet.slug}`}
                    className="flex items-center gap-2 rounded-full px-7 py-4 text-base font-semibold text-[#04030d]" style={{ background: 'var(--gc)' }}>
                    <Ticket size={20} aria-hidden="true" /> {ticketHref ? ticketLabel ?? 'Cumpără bilet' : 'Vezi programul'}
                  </Link>
                ) : (
                  <Link to="/evenimente" className="flex items-center gap-2 rounded-full px-7 py-4 text-base font-semibold text-[#04030d]" style={{ background: 'var(--gc)' }}>
                    <Ticket size={20} aria-hidden="true" /> Cumpără bilete
                  </Link>
                )}
                <button type="button" onClick={onOpenGalaxy} aria-haspopup="dialog" className="flex items-center gap-2 rounded-full border border-white/35 px-6 py-4 font-semibold hover:bg-white hover:text-[#04030d]">
                  <Orbit size={18} aria-hidden="true" /> Toată galaxia
                </button>
                {live && ticketHref && (
                  <Link to={`/evenimente?planet=${planet.slug}`} className="flex items-center gap-1 px-2 py-4 font-bold text-white/85 underline-offset-4 hover:underline">
                    Programul <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                )}
              </div>
            </div>
          ) : (
            <div className="mt-3 h-40" />
          )}
          {children && <div className="mt-6">{children}</div>}
        </div>
      </div>
    </section>
  )
}
