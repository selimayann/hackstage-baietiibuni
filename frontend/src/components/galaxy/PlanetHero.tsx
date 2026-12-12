// Owner: Ayan. Partea de sus a paginii Acasă: planeta pe care ești, mare, și celelalte favorite lângă ea.
// Glisezi (sau apeși săgețile, ori o planetă din lateral) și planetele se rotesc în adâncime, în 3D;
// aplicația se mută pe planeta din față. Toate planetele sunt mai jos, în sistemul solar (#galaxie).
import { ArrowDown, ArrowRight, ChevronLeft, ChevronRight, Ticket } from 'lucide-react'
import { useRef, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { Planet } from '../../api/types'
import { planetDates } from '../hud/people'
import './galaxy.css'
import { MAIN_PLANET } from './favorites'
import PlanetOrb, { seedOf } from './PlanetOrb'

export default function PlanetHero({ galaxyName, planets, favorites, current, onChoose, ticketHref, children }: {
  galaxyName: string | null
  planets: Planet[]
  /** slug-urile favorite, în ordine */
  favorites: string[]
  current: string
  onChoose: (slug: string) => void
  /** biletul evenimentului principal, pentru planeta principală */
  ticketHref?: string
  /** conținut în plus sub butoane (căutarea, numărătoarea) */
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
    <section className="gx-space relative z-10 flex min-h-[92vh] flex-col justify-end" style={{ '--gc': planet?.color ?? '#22d3ee' } as CSSProperties} aria-label="Planeta ta">
      <div className="gx-stars gx-stars--far" aria-hidden="true" />
      <div className="gx-stars" aria-hidden="true" />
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
                    <PlanetOrb color={p.color} look={p.look} ring={p.ring} moons={far ? 0 : p.moons} aura={p.slug === MAIN_PLANET} seed={seedOf(p.slug)} spin={far ? 90 : 55} paused={far > 2} />
                  </span>
                </button>
              )
            })}
            {shown.length > 1 && (
              <>
                <button type="button" className="gx-arrow left-0" onClick={() => go(index - 1)} disabled={index === 0} aria-label="Planeta dinainte"><ChevronLeft size={22} aria-hidden="true" /></button>
                <button type="button" className="gx-arrow right-0" onClick={() => go(index + 1)} disabled={index === shown.length - 1} aria-label="Planeta următoare"><ChevronRight size={22} aria-hidden="true" /></button>
              </>
            )}
          </div>
          {shown.length > 1 && (
            <div className="mt-1 flex justify-center gap-2.5" aria-hidden="true">
              {shown.map((p, i) => <span key={p.slug} className={`gx-dot ${i === index ? 'is-on' : ''}`} />)}
            </div>
          )}
        </div>

        {/* textul planetei din față */}
        <div className="relative z-10 min-w-0 lg:order-1" aria-live="polite">
          <p className="text-xs font-extrabold uppercase tracking-[0.3em] text-white/70">
            {galaxyName ? `Galaxia ${galaxyName}` : 'Galaxia'} · <span style={{ color: 'var(--gc)' }}>planeta ta</span>
          </p>
          {planet ? (
            <div key={planet.slug}>
              <h1 className="gx-name-wrap mt-3 text-6xl font-black uppercase leading-[0.9] tracking-tighter sm:text-8xl lg:text-9xl">
                <span className="gx-name">{planet.name}</span>
              </h1>
              <p className="gx-fade mt-4 text-lg font-bold">
                {planet.kind === 'festival' ? 'Festival' : 'Concert mare'} · {planet.city} · {planetDates(planet)}
              </p>
              <p className="gx-fade mt-1 max-w-xl text-white/75">{planet.tagline}</p>
              {planet.owner_name && <p className="gx-fade mt-1 text-sm text-white/60">Planeta lui {planet.owner_name}</p>}
              <div className="gx-fade mt-7 flex flex-wrap items-center gap-3">
                {live ? (
                  <Link to={index === 0 && ticketHref ? ticketHref : `/evenimente?planet=${planet.slug}`}
                    className="flex items-center gap-2 rounded-full px-7 py-4 text-base font-black uppercase tracking-wide text-[#04030d]" style={{ background: 'var(--gc)' }}>
                    <Ticket size={20} aria-hidden="true" /> {index === 0 && ticketHref ? 'Cumpără bilet' : 'Vezi programul'}
                  </Link>
                ) : (
                  <span className="rounded-full border border-white/30 px-6 py-4 font-bold uppercase tracking-wide text-white/80">Programul se anunță în curând</span>
                )}
                <a href="#galaxie" className="flex items-center gap-2 rounded-full border border-white/35 px-6 py-4 font-bold uppercase tracking-wide hover:bg-white hover:text-[#04030d]">
                  Toată galaxia <ArrowDown size={18} aria-hidden="true" />
                </a>
                {live && index === 0 && ticketHref && (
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
